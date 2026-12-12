create table public.research_question_evidence (
  topic_id uuid not null,
  question_id uuid not null,
  artifact_id uuid not null,
  primary key (question_id, artifact_id),
  foreign key (topic_id, question_id) references public.research_questions(topic_id, id) on delete cascade,
  foreign key (topic_id, artifact_id) references public.research_artifacts(topic_id, id) on delete cascade
);

create index research_question_evidence_topic on public.research_question_evidence(topic_id);
create index research_question_evidence_artifact on public.research_question_evidence(topic_id, artifact_id);

create table public.research_conclusions (
  topic_id uuid primary key references public.topics(id) on delete cascade,
  conclusion text not null check (char_length(btrim(conclusion)) between 1 and 12000)
);

alter table public.research_question_evidence enable row level security;
alter table public.research_conclusions enable row level security;
revoke all on public.research_question_evidence, public.research_conclusions from public, anon, authenticated;
grant select, insert, delete on public.research_question_evidence to authenticated;
grant select, insert on public.research_conclusions to authenticated;
grant update (conclusion) on public.research_conclusions to authenticated;

create policy question_evidence_read on public.research_question_evidence
  for select to authenticated using (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR', 'MEMBER'))
  );
create policy question_evidence_link on public.research_question_evidence
  for insert to authenticated with check (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR', 'MEMBER'))
    and exists (select 1 from public.research_artifacts a
      where a.id = artifact_id and a.topic_id = research_question_evidence.topic_id
        and a.artifact_type in ('SOURCE', 'EVIDENCE'))
  );
create policy question_evidence_unlink on public.research_question_evidence
  for delete to authenticated using (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR', 'MEMBER'))
  );

create policy research_conclusion_read on public.research_conclusions
  for select to authenticated using (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR', 'MEMBER'))
  );
create policy research_conclusion_create on public.research_conclusions
  for insert to authenticated with check (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR'))
  );
create policy research_conclusion_edit on public.research_conclusions
  for update to authenticated using (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR'))
  ) with check (
    exists (select 1 from public.topics t where t.id = topic_id and t.type = 'RESEARCH'
      and public.topic_privacy_allows(t.id)
      and public.topic_access_role(t.community_id) in ('OWNER', 'MODERATOR'))
  );
