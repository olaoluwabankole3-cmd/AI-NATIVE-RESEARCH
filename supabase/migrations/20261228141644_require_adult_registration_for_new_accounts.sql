-- Transient signup checks only. No date of birth, raw email, or plaintext ticket.
create table private.registration_checks (
  email_key bytea not null,
  provider text not null check (provider in ('email','google')),
  ticket_key bytea not null,
  checked_at timestamptz not null default clock_timestamp(),
  primary key (email_key,provider,ticket_key)
);
alter table private.registration_checks enable row level security;
revoke all on private.registration_checks from public, anon, authenticated, service_role;
create index registration_checks_expiration on private.registration_checks(checked_at);

-- Only the Next.js server may record a successful date and terms check.
create function public.record_registration_check(p_email text, p_provider text, p_ticket text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  address text := lower(btrim(p_email));
  key_hash bytea := sha256(convert_to(address,'UTF8'));
begin
  if address is null or address !~ '^[^@[:space:]]+@[^@[:space:]]+$' or length(address)>254
     or p_provider is null or p_provider not in ('email','google')
     or p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid registration request';
  end if;
  delete from private.registration_checks where checked_at <= clock_timestamp() - interval '5 minutes';
  -- Never change an existing user, even if they choose the signup screen.
  if exists (select from auth.users where lower(email)=address) then return; end if;
  if p_provider='google' then
    -- OAuth metadata is supplied by Google. Bind to the verified address returned by Auth.
    insert into private.registration_checks(email_key,provider,ticket_key)
      values (key_hash,'google',''::bytea)
      on conflict (email_key,provider,ticket_key) do update set checked_at=clock_timestamp();
  else
    insert into private.registration_checks(email_key,provider,ticket_key)
      values (key_hash,'email',sha256(convert_to(p_ticket,'UTF8')));
  end if;
end;
$$;
revoke all on function public.record_registration_check(text,text,text) from public,anon,authenticated;
grant execute on function public.record_registration_check(text,text,text) to service_role;

create function private.require_adult_registration()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  method text := new.raw_app_meta_data->>'provider';
  ticket text := new.raw_user_meta_data->>'converge_signup_ticket';
  proof bytea;
  checked timestamptz;
begin
  if method='email' and ticket ~ '^[0-9a-f]{64}$' then
    proof := sha256(convert_to(ticket,'UTF8'));
  elsif method='google' and new.raw_user_meta_data->>'email_verified'='true'
       and new.raw_user_meta_data->>'iss'='https://accounts.google.com'
       and lower(new.raw_user_meta_data->>'email')=lower(new.email) then
    proof := ''::bytea;
  else
    raise exception 'Complete registration on Converge';
  end if;
  delete from private.registration_checks c where
    c.email_key=sha256(convert_to(lower(btrim(new.email)),'UTF8')) and c.provider=method
    and c.ticket_key=proof and c.checked_at > clock_timestamp()-interval '5 minutes'
    returning c.checked_at into checked;
  if checked is null then raise exception 'Complete registration on Converge'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'converge_signup_ticket';
  new.raw_app_meta_data := new.raw_app_meta_data || jsonb_build_object('converge_adult_declared_at',checked,'converge_terms','adult-v1');
  return new;
end;
$$;
revoke all on function private.require_adult_registration() from public,anon,authenticated,service_role;
