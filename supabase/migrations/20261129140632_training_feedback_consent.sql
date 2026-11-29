-- Students can opt in per submitted assignment, and withdraw before subsequent drafts.
create table public.training_feedback_consents(
 community_id uuid not null,
 submission_id uuid primary key,
 student_id uuid not null references auth.users(id) on delete cascade,
 allowed boolean not null default false,
 updated_at timestamptz not null default now(),
 foreign key(community_id,submission_id) references public.training_submissions(community_id,id) on delete cascade
);
create index training_feedback_consents_student_idx on public.training_feedback_consents(student_id);
alter table public.training_feedback_consents enable row level security;
revoke all on public.training_feedback_consents from public,anon,authenticated,service_role;
grant select,insert,update on public.training_feedback_consents to service_role;
create function public.set_training_feedback_consent(p_community uuid,p_submission uuid,p_student uuid,p_allowed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.training_submissions s join public.training_assessments a on a.community_id=s.community_id and a.id=s.assessment_id
 join public.communities c on c.id=s.community_id join public.community_members m on m.community_id=c.id and m.user_id=p_student
 where s.community_id=p_community and s.id=p_submission and s.student_id=p_student and a.kind='ASSIGNMENT'
 and c.purpose='TRAINING' and c.visibility='PRIVATE' and c.created_by<>p_student
 and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_student)) then return false; end if;
 insert into public.training_feedback_consents(community_id,submission_id,student_id,allowed) values(p_community,p_submission,p_student,p_allowed)
 on conflict(submission_id) do update set allowed=excluded.allowed,updated_at=clock_timestamp()
 where training_feedback_consents.student_id=p_student and training_feedback_consents.community_id=p_community;
 return found;
end;
$$;
revoke all on function public.set_training_feedback_consent(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_training_feedback_consent(uuid,uuid,uuid,boolean) to service_role;
