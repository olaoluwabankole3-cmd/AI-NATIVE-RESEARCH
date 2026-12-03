alter table public.communities
  drop constraint communities_purpose_check,
  add constraint communities_purpose_check
    check (purpose in ('RESEARCH', 'TRAINING', 'SOCIAL'));
