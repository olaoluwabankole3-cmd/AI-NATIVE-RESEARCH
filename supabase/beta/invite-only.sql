-- REVIEW ONLY. Keep outside automatic migrations until the beta release is approved.
begin;
set local lock_timeout = '3s';
create schema beta_private;
revoke all on schema beta_private from public,anon,authenticated;
create table beta_private.invitations (
  email text primary key check(email=lower(trim(email)) and position('@' in email)>1),
  expires_at timestamptz not null default now()+interval '14 days'
);
create table beta_private.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  invited_email text,
  expires_at timestamptz,
  activated_at timestamptz,
  revoked_at timestamptz
);
create table beta_private.acceptances (
  user_id uuid references beta_private.members(user_id) on delete cascade,
  revision text not null,
  adult boolean not null check(adult),
  terms boolean not null check(terms),
  privacy_ack boolean not null check(privacy_ack),
  accepted_at timestamptz not null default now(),
  primary key(user_id,revision)
);
revoke all on all tables in schema beta_private from public,anon,authenticated;
create function beta_private.current_revision() returns text language sql immutable as $$ select '2026-12-18.1'::text $$;

-- Temporarily lock account writes so no accounts can slip between snapshot and trigger.
lock table auth.users in share row exclusive mode;
insert into beta_private.members(user_id) select id from auth.users;
create function beta_private.admit_invited() returns trigger
language plpgsql security definer set search_path='' as $$
declare deadline timestamptz;
begin
  if new.email is null or new.is_anonymous is true then raise exception 'Invitation required'; end if;
  delete from beta_private.invitations
    where email=lower(trim(new.email)) and expires_at>now()
    returning expires_at into deadline;
  if not found then raise exception 'Invitation required'; end if;
  insert into beta_private.members(user_id,invited_email,expires_at)
    values(new.id,lower(trim(new.email)),deadline);
  return new;
end $$;
create trigger beta_admit_invited after insert on auth.users
  for each row execute function beta_private.admit_invited();

create function public.beta_access_status() returns text
language sql stable security definer set search_path='' as $$
  select coalesce((
    select case
      when m.revoked_at is not null or u.email_confirmed_at is null then 'closed'
      when m.activated_at is null and m.invited_email is not null and
        (m.invited_email is distinct from lower(trim(u.email)) or m.expires_at<=now()) then 'closed'
      when exists(select 1 from beta_private.acceptances a where a.user_id=m.user_id
        and a.revision=beta_private.current_revision()) then 'accepted'
      else 'eligible' end
    from beta_private.members m join auth.users u on u.id=m.user_id
    where m.user_id=auth.uid()
  ),'closed')
$$;
create function public.accept_beta_terms(p_version text,p_adult boolean,p_terms boolean,p_privacy boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or p_version is distinct from beta_private.current_revision()
     or p_adult is not true or p_terms is not true or p_privacy is not true then return false; end if;
  perform 1 from beta_private.members where user_id=actor for update;
  if public.beta_access_status() not in ('eligible','accepted') then return false; end if;
  insert into beta_private.acceptances(user_id,revision,adult,terms,privacy_ack)
    values(actor,p_version,true,true,true) on conflict do nothing;
  update beta_private.members set activated_at=coalesce(activated_at,now()),invited_email=null,
    expires_at=null where user_id=actor;
  return true;
end $$;
revoke all on function public.beta_access_status(),public.accept_beta_terms(text,boolean,boolean,boolean) from public,anon;
grant execute on function public.beta_access_status(),public.accept_beta_terms(text,boolean,boolean,boolean) to authenticated;

-- Restrict direct signed-in table reads/writes and Storage access independently of the UI.
do $$
declare t record;
begin
  for t in select schemaname,tablename from pg_tables where
    (schemaname='public' or (schemaname='storage' and tablename='objects')) and rowsecurity
  loop
    execute format('create policy beta_consent_required on %I.%I as restrictive for all to authenticated using ((select public.beta_access_status()) = ''accepted'') with check ((select public.beta_access_status()) = ''accepted'')',t.schemaname,t.tablename);
  end loop;
end $$;

-- Apply the same check to PostgREST calls to privileged business functions.
create function public.check_beta_request() returns void language plpgsql security invoker set search_path='' as $$
begin
  if current_user='authenticated' then
    if coalesce(current_setting('request.path',true),'') in ('/rpc/beta_access_status','/rpc/accept_beta_terms') then return; end if;
    if public.beta_access_status()<>'accepted' then raise insufficient_privilege using message='Beta confirmation required'; end if;
  end if;
end $$;
revoke all on function public.check_beta_request() from public;
grant execute on function public.check_beta_request() to authenticated,anon,service_role;
revoke all on all functions in schema beta_private from public,anon,authenticated;
do $$ begin
  if exists(select from pg_db_role_setting s,unnest(s.setconfig) v where v like 'pgrst.db_pre_request=%' and s.setrole in (0,'authenticator'::regrole))
  then raise exception 'Review existing pre-request hook before installing'; end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.check_beta_request';
notify pgrst,'reload config';
notify pgrst,'reload schema';
commit;
