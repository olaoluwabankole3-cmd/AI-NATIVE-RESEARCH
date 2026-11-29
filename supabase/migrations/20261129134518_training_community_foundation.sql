-- Existing communities keep their behavior; training is permanently private.
alter table public.communities add column purpose text not null default 'RESEARCH';
alter table public.communities add constraint communities_purpose_check check(purpose in ('RESEARCH','TRAINING'));
alter table public.communities add constraint training_community_private check(purpose <> 'TRAINING' or visibility = 'PRIVATE');

create function public.prevent_community_purpose_change() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.purpose is distinct from old.purpose then raise exception 'Community purpose cannot be changed' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function public.prevent_community_purpose_change() from public;
create trigger immutable_community_purpose before update of purpose on public.communities
for each row execute function public.prevent_community_purpose_change();

create function public.enforce_training_topic_type() returns trigger
language plpgsql security invoker set search_path='' as $$
declare kind text; previous_kind text;
begin
  select purpose into kind from public.communities where id=new.community_id;
  if kind='TRAINING' and new.type::text<>'DISCUSSION' then raise exception 'Training supports class discussions only' using errcode='23514'; end if;
  if TG_OP='UPDATE' and new.community_id is distinct from old.community_id then
    select purpose into previous_kind from public.communities where id=old.community_id;
    if kind='TRAINING' or previous_kind='TRAINING' then raise exception 'Training discussions cannot move between communities' using errcode='23514'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_training_topic_type() from public;
create trigger enforce_training_topic_type before insert or update of community_id,type on public.topics
for each row execute function public.enforce_training_topic_type();

-- Until course-aware tutors are implemented, refuse research artifacts and research agent attachment.
create function public.prevent_training_research_records() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from public.topics t join public.communities c on c.id=t.community_id where t.id=new.topic_id and c.purpose='TRAINING') then
    raise exception 'Research records and research agents are not supported in training' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_training_research_records() from public;
create trigger training_no_research_artifacts before insert or update of topic_id on public.research_artifacts
for each row execute function public.prevent_training_research_records();
create trigger training_no_research_agents before insert or update of topic_id,participant_type on public.topic_participants
for each row when (new.participant_type::text='AGENT') execute function public.prevent_training_research_records();

create table public.training_modules(
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null check(char_length(title) between 1 and 180),
  objectives text not null check(char_length(objectives) between 1 and 4000),
  material text not null default '' check(char_length(material)<=12000),
  position integer not null check(position between 1 and 200),
  covered boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(community_id,position)
);
create index training_modules_creator_idx on public.training_modules(created_by);
alter table public.training_modules enable row level security;
revoke all on public.training_modules from public,anon,authenticated,service_role;
grant select,insert,update on public.training_modules to service_role;
