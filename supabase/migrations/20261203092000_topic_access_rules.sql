-- This check supplements the existing community visibility and ban policies.
create function public.topic_privacy_allows(p_topic uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.topics t join public.communities c on c.id = t.community_id
    where t.id = p_topic and (not t.requires_approval or (
      not exists (select 1 from public.community_bans b where b.community_id=c.id and b.user_id=auth.uid())
      and (c.created_by=auth.uid() or exists (
        select 1 from public.community_members m where m.community_id=c.id and m.user_id=auth.uid()
        and (m.role::text in ('OWNER','MODERATOR') or exists (
          select 1 from public.topic_join_requests r where r.topic_id=t.id and r.user_id=m.user_id and r.status='APPROVED'
        ))
      ))
    ))
  );
$$;
revoke all on function public.topic_privacy_allows(uuid) from public;
grant execute on function public.topic_privacy_allows(uuid) to anon, authenticated;

create policy topic_privacy_read on public.topics as restrictive for select
  using (public.topic_privacy_allows(id));
create policy topic_privacy_update on public.topics as restrictive for update
  using (public.topic_privacy_allows(id) and channel_kind='TOPIC');
create policy topic_privacy_delete on public.topics as restrictive for delete
  using (public.topic_privacy_allows(id) and channel_kind='TOPIC');

do $$
declare related text;
begin
  foreach related in array array['posts','topic_participants','agent_executions',
    'research_artifacts','research_evidence_edges','research_outcome_decisions',
    'research_outcome_versions','research_review_events','research_source_verifications','activity_posts']
  loop
    execute format('create policy topic_private_records on public.%I as restrictive for all
      using (topic_id is null or public.topic_privacy_allows(topic_id))
      with check (topic_id is null or public.topic_privacy_allows(topic_id))', related);
  end loop;
end;
$$;

-- Changing access and preserving membership occur in the same transaction.
create function public.retain_topic_contributors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.topic_join_requests(topic_id,user_id,status,reviewed_at)
  select new.id, u.user_id, 'APPROVED', now() from (
    select new.created_by as user_id union
    select tp.user_id from public.posts p join public.topic_participants tp on tp.id=p.participant_id
    where p.topic_id=new.id and tp.topic_id=new.id and tp.participant_type::text='HUMAN'
  ) u where u.user_id is not null
  on conflict (topic_id,user_id) do update set status='APPROVED',reviewed_at=now(),reviewed_by=null;
  return new;
end;
$$;
revoke all on function public.retain_topic_contributors() from public, anon, authenticated;
create trigger retain_topic_contributors after update of requires_approval on public.topics
  for each row when (not old.requires_approval and new.requires_approval)
  execute function public.retain_topic_contributors();

create function public.guard_topic_channel_settings() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op='UPDATE' and (new.community_id<>old.community_id or new.channel_kind<>old.channel_kind) then
    raise exception 'Topics cannot change community or channel kind';
  end if;
  if current_user in ('anon','authenticated') then
    if tg_op='INSERT' and new.channel_kind<>'TOPIC' then raise exception 'Reserved community channel'; end if;
    if new.requires_approval or (tg_op='UPDATE' and old.requires_approval) then
      if not exists(select 1 from public.communities c where c.id=new.community_id and c.created_by=auth.uid())
         and (tg_op='INSERT' or new.requires_approval is distinct from old.requires_approval)
      then raise exception 'Only the community owner can set topic access'; end if;
    end if;
  end if;
  if new.requires_approval and not exists(select 1 from public.communities c where c.id=new.community_id and c.visibility::text='PRIVATE') then
    raise exception 'Approval-only topics require a private community';
  end if;
  return new;
end;
$$;
create trigger guard_topic_channel_settings before insert or update on public.topics
  for each row execute function public.guard_topic_channel_settings();

create function public.topic_access_role(p_community uuid) returns text
language sql stable security definer set search_path='' as $$
  select case when c.created_by=auth.uid() then 'OWNER' else m.role::text end
  from public.communities c left join public.community_members m
    on m.community_id=c.id and m.user_id=auth.uid()
  where c.id=p_community and auth.uid() is not null and not exists(
    select 1 from public.community_bans b where b.community_id=c.id and b.user_id=auth.uid()
  );
$$;
revoke all on function public.topic_access_role(uuid) from public, anon;
grant execute on function public.topic_access_role(uuid) to authenticated;

create function public.request_topic_access(p_topic uuid) returns void
language plpgsql security definer set search_path='' as $$
declare t public.topics;
begin
  select * into t from public.topics where id=p_topic for share;
  if t.id is null or not t.requires_approval or public.topic_access_role(t.community_id) is null then
    raise exception 'Topic access request unavailable';
  end if;
  insert into public.topic_join_requests(topic_id,user_id) values(p_topic,auth.uid())
  on conflict(topic_id,user_id) do update set status='PENDING',requested_at=now(),reviewed_at=null,reviewed_by=null
  where topic_join_requests.status='REJECTED';
end;
$$;
create function public.review_topic_access(p_topic uuid,p_user uuid,p_approve boolean) returns void
language plpgsql security definer set search_path='' as $$
declare t public.topics;
begin
  select * into t from public.topics where id=p_topic for share;
  if t.id is null or not t.requires_approval or coalesce(public.topic_access_role(t.community_id),'') not in ('OWNER','MODERATOR') then
    raise exception 'Community moderation permission required';
  end if;
  update public.topic_join_requests set status=case when p_approve then 'APPROVED' else 'REJECTED' end,
    reviewed_at=now(),reviewed_by=auth.uid() where topic_id=p_topic and user_id=p_user and status='PENDING';
  if not found then raise exception 'Request is no longer pending'; end if;
end;
$$;
revoke all on function public.request_topic_access(uuid), public.review_topic_access(uuid,uuid,boolean) from public,anon;
grant execute on function public.request_topic_access(uuid), public.review_topic_access(uuid,uuid,boolean) to authenticated;

-- The private directory exposes the topic title so a member can request access.
-- Topic bodies, messages, and AI records continue through the topic read policy.
create function public.private_topic_directory(p_community uuid)
returns table(topic_id uuid,title text,request_status text)
language sql stable security definer set search_path='' as $$
  select t.id,t.title,r.status from public.topics t
  left join public.topic_join_requests r on r.topic_id=t.id and r.user_id=auth.uid()
  where t.community_id=p_community and t.requires_approval and public.topic_access_role(p_community) is not null
    and not public.topic_privacy_allows(t.id) order by t.title,t.id;
$$;
create function public.pending_topic_requests(p_community uuid)
returns table(topic_id uuid,title text,user_id uuid,display_name text)
language sql stable security definer set search_path='' as $$
  select t.id,t.title,r.user_id,coalesce(p.display_name,p.username,'Community member')::text
  from public.topic_join_requests r join public.topics t on t.id=r.topic_id
  left join public.profiles p on p.id=r.user_id
  where t.community_id=p_community and t.requires_approval and r.status='PENDING'
    and public.topic_access_role(p_community) in ('OWNER','MODERATOR') order by r.requested_at;
$$;
revoke all on function public.private_topic_directory(uuid), public.pending_topic_requests(uuid) from public,anon;
grant execute on function public.private_topic_directory(uuid), public.pending_topic_requests(uuid) to authenticated;

create function public.guard_announcement_post() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.topics t where t.id=new.topic_id and t.channel_kind='ANNOUNCEMENTS')
    and not exists(
      select 1 from public.topics t join public.communities c on c.id=t.community_id
      join public.topic_participants p on p.id=new.participant_id and p.topic_id=t.id
      where t.id=new.topic_id and p.participant_type::text='HUMAN'
      and (auth.uid() is null or p.user_id=auth.uid())
      and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p.user_id)
      and (p.user_id=c.created_by or exists(select 1 from public.community_members m where m.community_id=c.id
        and m.user_id=p.user_id and m.role::text in ('OWNER','MODERATOR')))
    ) then raise exception 'Only the owner and moderators can post announcements'; end if;
  return new;
end;
$$;
revoke all on function public.guard_announcement_post() from public,anon,authenticated;
create trigger guard_announcement_post before insert or update on public.posts
  for each row execute function public.guard_announcement_post();

create function public.set_topic_approval(p_topic uuid,p_required boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.topics t set requires_approval=p_required
  from public.communities c where t.id=p_topic and t.channel_kind='TOPIC'
    and t.community_id=c.id and c.visibility::text='PRIVATE' and c.created_by=auth.uid()
    and public.topic_access_role(c.id)='OWNER';
  if not found then raise exception 'Only the private community owner can change topic access'; end if;
end;
$$;
revoke all on function public.set_topic_approval(uuid,boolean) from public,anon;
grant execute on function public.set_topic_approval(uuid,boolean) to authenticated;
