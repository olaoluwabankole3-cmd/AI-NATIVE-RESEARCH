-- One bounded speech-turn lease per community. No prompts, transcripts or audio stored.
create table public.community_ai_call_turns(
 community_id uuid primary key references public.communities(id) on delete cascade,
 meeting_id text not null, turn_id uuid not null, owner_id uuid references auth.users(id) on delete cascade,
 turn_count integer not null check(turn_count between 1 and 8),
 reserved_at timestamptz not null, token_issued boolean not null default false
);
alter table public.community_ai_call_turns enable row level security;
revoke all on public.community_ai_call_turns from public,anon,authenticated,service_role;
grant select,insert,update on public.community_ai_call_turns to service_role;
create function public.reserve_community_ai_call_turn(p_community uuid,p_meeting text,p_owner uuid,p_turn uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare reserved uuid; current_at timestamptz:=clock_timestamp();
begin
 if not exists(select 1 from public.communities c join public.community_group_call_rooms r on r.community_id=c.id where c.id=p_community and c.created_by=p_owner and r.meeting_id::text=p_meeting and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_owner)) then return false; end if;
 insert into public.community_ai_call_turns as t(community_id,meeting_id,turn_id,owner_id,turn_count,reserved_at,token_issued)
 values(p_community,p_meeting,p_turn,p_owner,1,current_at,false)
 on conflict(community_id) do update set meeting_id=p_meeting,turn_id=p_turn,owner_id=p_owner,turn_count=case when t.meeting_id=p_meeting then t.turn_count+1 else 1 end,reserved_at=current_at,token_issued=false
 where t.meeting_id<>p_meeting or (t.turn_count<8 and t.reserved_at<=current_at-interval '90 seconds')
 returning turn_id into reserved;
 return reserved is not null;
end;
$$;
revoke all on function public.reserve_community_ai_call_turn(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_community_ai_call_turn(uuid,text,uuid,uuid) to service_role;
