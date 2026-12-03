-- Existing user-created topics retain their identity, contents and access mode.
alter table public.topics
  add column channel_kind text not null default 'TOPIC'
    check (channel_kind in ('GENERAL', 'ANNOUNCEMENTS', 'TOPIC')),
  add column requires_approval boolean not null default false,
  add constraint system_channels_are_open check (channel_kind = 'TOPIC' or not requires_approval);

create unique index topics_one_system_channel_per_community
  on public.topics (community_id, channel_kind) where channel_kind <> 'TOPIC';

-- Topic membership decisions are managed by the authenticated moderation API.
create table public.topic_join_requests (
  topic_id uuid not null references public.topics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  primary key (topic_id, user_id)
);
alter table public.topic_join_requests enable row level security;
revoke all on public.topic_join_requests from public, anon, authenticated;
grant select, insert, update, delete on public.topic_join_requests to service_role;

create table public.topic_group_call_rooms (
  topic_id uuid primary key references public.topics(id) on delete cascade,
  meeting_id uuid unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.topic_group_call_rooms enable row level security;
revoke all on public.topic_group_call_rooms from public, anon, authenticated;
grant select, insert, update, delete on public.topic_group_call_rooms to service_role;

create function public.seed_community_channels() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.topics (community_id, title, body, type, created_by, channel_kind)
  values (new.id, 'General', 'Community conversation.', 'DISCUSSION', new.created_by, 'GENERAL'),
         (new.id, 'Announcements', 'Updates from the community owner and moderators.', 'DISCUSSION', new.created_by, 'ANNOUNCEMENTS');
  return new;
end;
$$;
revoke all on function public.seed_community_channels() from public, anon, authenticated;
create trigger seed_community_channels after insert on public.communities
  for each row execute function public.seed_community_channels();

insert into public.topics (community_id, title, body, type, created_by, channel_kind)
select c.id, s.title, s.body, 'DISCUSSION', c.created_by, s.kind
from public.communities c cross join (values
  ('GENERAL','General','Community conversation.'),
  ('ANNOUNCEMENTS','Announcements','Updates from the community owner and moderators.')
) s(kind,title,body)
on conflict (community_id, channel_kind) where channel_kind <> 'TOPIC' do nothing;
