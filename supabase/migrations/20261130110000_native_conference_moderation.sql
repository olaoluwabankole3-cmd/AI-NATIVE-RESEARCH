-- Staged migration: do not apply to production before native media acceptance.
create table public.native_conference_sessions(
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references public.communities(id) on delete cascade,
 started_by uuid references auth.users(id) on delete set null,
 started_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '30 minutes'),
 ended_at timestamptz,
 media_deleted_at timestamptz,
 check(expires_at>started_at)
);
create unique index native_conference_one_open on public.native_conference_sessions(community_id) where ended_at is null;
create index native_conference_cleanup on public.native_conference_sessions(expires_at,ended_at);
create table public.native_conference_exclusions(
 session_id uuid not null references public.native_conference_sessions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 removed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(session_id,user_id)
);
alter table public.native_conference_sessions enable row level security;
alter table public.native_conference_exclusions enable row level security;
revoke all on public.native_conference_sessions,public.native_conference_exclusions from public,anon,authenticated,service_role;
grant select,insert,update on public.native_conference_sessions to service_role;
grant select,insert on public.native_conference_exclusions to service_role;
create function public.open_native_conference(p_community uuid,p_actor uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare sid uuid; owner_id uuid;
begin
 perform pg_advisory_xact_lock(hashtext('native-conference:'||p_community::text));
 select c.created_by into owner_id from public.communities c where c.id=p_community;
 if not found or p_actor is null or exists(select 1 from public.community_bans b where b.community_id=p_community and b.user_id=p_actor)
 or (p_actor is distinct from owner_id and not exists(select 1 from public.community_members m where m.community_id=p_community and m.user_id=p_actor)) then
 raise exception 'Approved membership required' using errcode='42501'; end if;
 update public.native_conference_sessions set ended_at=clock_timestamp() where community_id=p_community and ended_at is null and expires_at<=clock_timestamp();
 select id into sid from public.native_conference_sessions where community_id=p_community and ended_at is null;
 if sid is not null then return sid; end if;
 if p_actor is distinct from owner_id then return null; end if;
 insert into public.native_conference_sessions(community_id,started_by) values(p_community,p_actor) returning id into sid;
 return sid;
end;
$$;
revoke all on function public.open_native_conference(uuid,uuid) from public,anon,authenticated;
grant execute on function public.open_native_conference(uuid,uuid) to service_role;
