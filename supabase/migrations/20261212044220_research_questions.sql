create table public.research_questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  parent_id uuid,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 500),
  finding text check (finding is null or char_length(btrim(finding)) between 1 and 4000),
  created_at timestamptz not null default now(),
  unique (topic_id, id),
  foreign key (topic_id, parent_id) references public.research_questions(topic_id, id) on delete cascade,
  check (id is distinct from parent_id)
);

create index research_questions_topic_order on public.research_questions(topic_id, created_at, id);
create index research_questions_parent on public.research_questions(topic_id, parent_id);
alter table public.research_questions enable row level security;
revoke all on public.research_questions from public, anon, authenticated;
grant select on public.research_questions to authenticated;
grant insert (topic_id, parent_id, question), update (finding) on public.research_questions to authenticated;

create policy research_questions_read on public.research_questions
  for select to authenticated using (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR', 'MEMBER')
      and public.topic_privacy_allows(t.id))
  );

create policy research_questions_create on public.research_questions
  for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
        and public.topic_privacy_allows(t.id)
        and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR', 'MEMBER')
    )
  );

create policy research_questions_resolve on public.research_questions
  for update to authenticated
  using (
    exists (
      select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
        and public.topic_privacy_allows(t.id)
        and (
          public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR')
          or (created_by = (select auth.uid()) and public.topic_access_role(t.community_id) = 'MEMBER')
        )
    )
  )
  with check (
    exists (
      select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
        and public.topic_privacy_allows(t.id)
        and (
          public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR')
          or (created_by = (select auth.uid()) and public.topic_access_role(t.community_id) = 'MEMBER')
        )
    )
  );
