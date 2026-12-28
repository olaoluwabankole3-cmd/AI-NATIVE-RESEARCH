-- Run as database administrator in a single transaction. Never commit fixtures.
begin;
set local lock_timeout='2s';
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  fixture uuid;
  mail text;
  ticket text;
  denied boolean;
begin
  if exists (select from pg_proc p where pronamespace='public'::regnamespace and prosecdef and has_function_privilege('anon',p.oid,'execute') and proname <> 'get_profile_social_summary') then raise exception 'Unexpected guest grant'; end if;
  if exists (select from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated') and privilege_type in ('TRIGGER','TRUNCATE','REFERENCES')) then raise exception 'Unexpected table privilege'; end if;
  -- Exercise the active registration gate. All fixtures and checks roll back.
  foreach fixture in array array[a,b,c] loop
    mail := fixture::text || '@example.invalid';
    ticket := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    set local role service_role;
    perform public.record_registration_check(mail,'email',ticket);
    reset role;
    insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data)
      values(fixture,mail,'{"provider":"email","providers":["email"]}',jsonb_build_object('converge_signup_ticket',ticket));
    if not exists (select from auth.users where id=fixture and raw_app_meta_data ? 'converge_adult_declared_at') then
      raise exception 'Missing signup receipt';
    end if;
  end loop;
  update public.profiles set profile_visibility=case when id=a then 'public' when id=b then 'members' else 'private' end where id in(a,b,c);
  set local role anon;
  if (select count(*) from public.profiles where id in(a,b,c)) <> 1 or not exists(select from public.profiles where id=a) then raise exception 'Guest profile table visibility'; end if;
  if (select count(*) from public.get_profile_social_summary(a)) <> 1 or exists(select from public.get_profile_social_summary(b)) or exists(select from public.get_profile_social_summary(c)) then raise exception 'Guest visibility'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',a::text,true);
  set local role authenticated;
  if (select count(*) from public.profiles where id in(a,b,c)) <> 2 or exists (select from public.profiles where id=c) then raise exception 'Member profile table visibility'; end if;
  if exists(select from public.get_profile_social_summary(c)) then raise exception 'Private summary'; end if;
  if not public.toggle_follow_user(b) then raise exception 'Follow'; end if;
  perform public.block_user(b);
  perform public.block_user(b);
  if not public.users_blocked(a,b) or public.toggle_follow_user(b) then raise exception 'Block or unfollow'; end if;
  denied:=false;
  begin perform public.toggle_follow_user(b);
  exception when raise_exception then denied:=sqlerrm='This member could not be found.'; end;
  if not denied then raise exception 'Blocked follow'; end if;
  denied:=false;
  begin perform public.toggle_follow_user(c);
  exception when raise_exception then denied:=sqlerrm='This member could not be found.'; end;
  if not denied then raise exception 'Private follow'; end if;
  perform public.block_user(c);
  if not public.users_blocked(a,c) then raise exception 'Private target block'; end if;
  perform public.unblock_user(c);
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.unblock_user(a);
  if not public.users_blocked(a,b) then raise exception 'Reverse unblock'; end if;
  denied:=false;
  begin perform public.toggle_follow_user(a);
  exception when raise_exception then denied:=sqlerrm='This member could not be found.'; end;
  if not denied then raise exception 'Reverse follow'; end if;
  perform set_config('request.jwt.claim.sub',c::text,true);
  if not exists(select from public.profiles where id=c) then raise exception 'Owner profile visibility'; end if;
  if public.users_blocked(a,b) then raise exception 'Third party block lookup'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.unblock_user(b);
  if public.users_blocked(a,b) then raise exception 'Unblock'; end if;
  if not public.toggle_follow_user(b) then raise exception 'Refollow'; end if;
  reset role;
end
$test$;
select 'checks passed' as result;
rollback;
