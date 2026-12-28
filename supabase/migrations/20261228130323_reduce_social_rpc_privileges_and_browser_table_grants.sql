-- Refuse drift. Keep existing function signatures and caller grants.
set local lock_timeout = '2s';
do $guard$
begin
  if md5(pg_get_functiondef('public.block_user(uuid)'::regprocedure)) <> 'ac6bb456e8398e8644083b06300c44c0'
    or md5(pg_get_functiondef('public.unblock_user(uuid)'::regprocedure)) <> '67bf9344b1e1f8b16cac43fc87005f0f'
    or md5(pg_get_functiondef('public.toggle_follow_user(uuid)'::regprocedure)) <> '4623ceb9e616b3f43a4f4e0c19c66896'
    or not (select relrowsecurity from pg_class where oid='public.user_blocks'::regclass)
  then raise exception 'Unexpected social function or policy configuration'; end if;
end
$guard$;

-- Blocking must also work when the other profile is private.
-- The existing auth.users foreign key validates the target.
CREATE OR REPLACE FUNCTION public.block_user(p_blocked_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to block members.'; end if;
  if p_blocked_user_id is null or p_blocked_user_id = v_user_id then raise exception 'Choose another member to block.'; end if;
  insert into public.user_blocks (blocker_id, blocked_id)
  values (v_user_id, p_blocked_user_id) on conflict do nothing;
exception when foreign_key_violation then
  raise exception 'Member not found.';
end;
$function$;

alter function public.unblock_user(uuid) security invoker;

-- Always allow removal of an existing follow, even after a block.
CREATE OR REPLACE FUNCTION public.toggle_follow_user(p_following_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_follower_id uuid := auth.uid();
  v_already_following boolean;
begin
  if v_follower_id is null then raise exception 'Sign in to follow members.'; end if;
  if p_following_id is null or p_following_id = v_follower_id then
    raise exception 'You cannot follow your own profile.';
  end if;
  select exists (
    select 1 from public.follows f
    where f.follower_id = v_follower_id and f.following_id = p_following_id
  ) into v_already_following;

  if v_already_following then
    delete from public.follows
    where follower_id = v_follower_id and following_id = p_following_id;
    return false;
  end if;

  if public.users_blocked(v_follower_id, p_following_id)
    or not exists (select 1 from public.profiles p where p.id = p_following_id
                   and p.profile_visibility in ('public','members')) then
    raise exception 'This member could not be found.';
  end if;

  insert into public.follows (follower_id, following_id)
  values (v_follower_id, p_following_id)
  on conflict (follower_id, following_id) do nothing;
  return true;
end;
$function$;

-- Browser roles need no schema management or table-wide deletion.
revoke truncate, references, trigger on table
  public.activity_comments,
  public.activity_likes,
  public.activity_posts,
  public.agent_executions,
  public.agents,
  public.communities,
  public.community_agents,
  public.community_bans,
  public.community_join_requests,
  public.community_members,
  public.connection_requests,
  public.direct_conversations,
  public.direct_messages,
  public.follows,
  public.notifications,
  public.organization_members,
  public.organizations,
  public.posts,
  public.profiles,
  public.research_artifacts,
  public.topic_participants,
  public.topics,
  public.user_blocks
from anon, authenticated;
