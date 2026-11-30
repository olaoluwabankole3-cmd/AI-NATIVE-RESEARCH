-- Development migration only. No question, response, or audio persisted.
create table public.native_ai_turns(
 id uuid primary key,
 session_id uuid not null references public.native_conference_sessions(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 state text not null check(state in ('PREPARING','READY','PLAYING','FINISHED','CANCELLED','FAILED','EXPIRED')),
 cancel_requested boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 lease_until timestamptz not null,
 updated_at timestamptz not null default clock_timestamp()
);
create unique index native_ai_one_turn on public.native_ai_turns(session_id) where state in ('PREPARING','READY','PLAYING');
create index native_ai_turn_history on public.native_ai_turns(session_id,created_at);
alter table public.native_ai_turns enable row level security;
revoke all on public.native_ai_turns from public,anon,authenticated,service_role;
grant select,insert,update on public.native_ai_turns to service_role;
create function public.reserve_native_ai_turn(p_session uuid,p_owner uuid,p_turn uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare deadline timestamptz;
begin
 perform pg_advisory_xact_lock(hashtext('native-ai-turn:'||p_session::text));
 select s.expires_at into deadline from public.native_conference_sessions s join public.communities c on c.id=s.community_id
 where s.id=p_session and s.ended_at is null and s.expires_at>clock_timestamp()+interval '20 seconds' and c.created_by=p_owner
 and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_owner);
 if not found then return false; end if;
 update public.native_ai_turns set state='EXPIRED',updated_at=clock_timestamp() where session_id=p_session and state in ('PREPARING','READY','PLAYING') and lease_until<=clock_timestamp();
 if exists(select 1 from public.native_ai_turns where session_id=p_session and state in ('PREPARING','READY','PLAYING')) then return false; end if;
 if (select count(*) from public.native_ai_turns where session_id=p_session)>=8 or exists(select 1 from public.native_ai_turns where session_id=p_session and created_at>clock_timestamp()-interval '30 seconds') then return false; end if;
 insert into public.native_ai_turns(id,session_id,owner_id,state,lease_until) values(p_turn,p_session,p_owner,'PREPARING',least(deadline,clock_timestamp()+interval '110 seconds'));
 return true;
end;
$$;
revoke all on function public.reserve_native_ai_turn(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_native_ai_turn(uuid,uuid,uuid) to service_role;
