-- Immutable published assessments and single-attempt private submissions.
create unique index training_modules_community_id_id_idx on public.training_modules(community_id,id);
create table public.training_assessments(
 id uuid primary key default gen_random_uuid(), community_id uuid not null references public.communities(id) on delete cascade,
 module_id uuid not null, kind text not null check(kind in ('ASSIGNMENT','PRACTICE')),
 title text not null check(char_length(title) between 1 and 180), instructions text not null check(char_length(instructions) between 1 and 6000),
 rubric text not null default '' check(char_length(rubric)<=6000), max_points integer not null check(max_points between 1 and 100),
 questions jsonb not null default '[]'::jsonb, due_at timestamptz not null, created_at timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null,
 unique(community_id,id), foreign key(community_id,module_id) references public.training_modules(community_id,id) on delete cascade,
 check(jsonb_typeof(questions)='array'), check(due_at>created_at),
 check((kind='ASSIGNMENT' and jsonb_array_length(questions)=0 and char_length(rubric)>0) or
 (kind='PRACTICE' and jsonb_array_length(questions) between 2 and 10 and max_points=jsonb_array_length(questions)))
);
create table public.training_submissions(
 id uuid primary key default gen_random_uuid(), community_id uuid not null, assessment_id uuid not null,
 student_id uuid references auth.users(id) on delete set null, body text not null default '' check(char_length(body)<=12000),
 answers jsonb not null default '[]'::jsonb check(jsonb_typeof(answers)='array'), created_at timestamptz not null default now(),
 unique(community_id,id), unique(assessment_id,student_id),
 foreign key(community_id,assessment_id) references public.training_assessments(community_id,id) on delete cascade
);
create table public.training_assessment_grades(
 submission_id uuid primary key, community_id uuid not null,
 points integer not null check(points between 0 and 100), feedback text not null check(char_length(feedback) between 1 and 6000),
 method text not null check(method in ('LECTURER','PRACTICE_AUTO')),
 graded_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
 foreign key(community_id,submission_id) references public.training_submissions(community_id,id) on delete cascade
);
create index training_assessments_community_module_idx on public.training_assessments(community_id,module_id);
create index training_submissions_community_student_idx on public.training_submissions(community_id,student_id);
create index training_submissions_community_assessment_idx on public.training_submissions(community_id,assessment_id);
alter table public.training_assessments enable row level security;
alter table public.training_submissions enable row level security;
alter table public.training_assessment_grades enable row level security;
revoke all on public.training_assessments,public.training_submissions,public.training_assessment_grades from public,anon,authenticated,service_role;
grant select,insert on public.training_assessments to service_role;
grant select,insert on public.training_submissions,public.training_assessment_grades to service_role;

create function public.submit_training_assessment(p_community uuid,p_assessment uuid,p_student uuid,p_body text,p_answers jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare assessment public.training_assessments%rowtype; sid uuid; score integer:=0; q jsonb; i integer:=0; chosen integer;
begin
 if not exists(select 1 from public.communities c join public.community_members m on m.community_id=c.id
 where c.id=p_community and c.purpose='TRAINING' and c.visibility='PRIVATE' and c.created_by<>p_student and m.user_id=p_student
 and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_student))
 then raise exception 'Approved student access required' using errcode='42501'; end if;
 select * into assessment from public.training_assessments where id=p_assessment and community_id=p_community;
 if not found then raise exception 'Assessment not found' using errcode='22023'; end if;
 if clock_timestamp()>=assessment.due_at then raise exception 'Deadline has passed' using errcode='22023'; end if;
 if assessment.kind='ASSIGNMENT' then
   if p_body is null or char_length(trim(p_body))<1 or char_length(p_body)>12000 or p_answers is distinct from '[]'::jsonb then raise exception 'Invalid written submission' using errcode='22023'; end if;
 else
   if p_body is distinct from '' or jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers)<>assessment.max_points then raise exception 'Invalid quiz submission' using errcode='22023'; end if;
   for q in select value from jsonb_array_elements(assessment.questions) loop
     if jsonb_typeof(p_answers->i) is distinct from 'number' or (p_answers->>i) !~ '^[0-3]$' then raise exception 'Invalid answer' using errcode='22023'; end if;
     chosen:=(p_answers->>i)::integer;
     if chosen=(q->>'correctIndex')::integer then score:=score+1; end if;
     i:=i+1;
   end loop;
 end if;
 insert into public.training_submissions(community_id,assessment_id,student_id,body,answers)
 values(p_community,p_assessment,p_student,p_body,p_answers) returning id into sid;
 if assessment.kind='PRACTICE' then
   insert into public.training_assessment_grades(submission_id,community_id,points,feedback,method)
   values(sid,p_community,score,'Practice score based on the lecturer-published answer key. This is not a formal assignment grade.','PRACTICE_AUTO');
 end if;
 return sid;
end;
$$;
create function public.grade_training_assignment(p_community uuid,p_submission uuid,p_lecturer uuid,p_points integer,p_feedback text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare maximum integer;
begin
 if not exists(select 1 from public.communities c where c.id=p_community and c.purpose='TRAINING' and c.visibility='PRIVATE' and c.created_by=p_lecturer
 and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_lecturer)) then raise exception 'Lecturer access required' using errcode='42501'; end if;
 select a.max_points into maximum from public.training_submissions s join public.training_assessments a on a.community_id=s.community_id and a.id=s.assessment_id
 where s.community_id=p_community and s.id=p_submission and a.kind='ASSIGNMENT' and s.student_id is distinct from p_lecturer;
 if not found or p_points is null or p_points<0 or p_points>maximum or p_feedback is null or char_length(trim(p_feedback))<1 or char_length(p_feedback)>6000
 then raise exception 'Invalid assignment grade' using errcode='22023'; end if;
 insert into public.training_assessment_grades(submission_id,community_id,points,feedback,method,graded_by)
 values(p_submission,p_community,p_points,p_feedback,'LECTURER',p_lecturer);
 return p_submission;
end;
$$;
revoke all on function public.submit_training_assessment(uuid,uuid,uuid,text,jsonb),public.grade_training_assignment(uuid,uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.submit_training_assessment(uuid,uuid,uuid,text,jsonb),public.grade_training_assignment(uuid,uuid,uuid,integer,text) to service_role;
