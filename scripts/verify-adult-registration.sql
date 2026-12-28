begin;
do $checks$
declare
  mail text:= gen_random_uuid()::text||'@example.invalid';
  g text:= gen_random_uuid()::text||'@example.invalid';
  proof text:=repeat('a',64);
  uid uuid:=gen_random_uuid();
  m jsonb:=jsonb_build_object('converge_signup_ticket',proof);
  gm jsonb:=jsonb_build_object('email_verified',true,'email',g,'iss','https://accounts.google.com','sub','test');
  a jsonb:='{"provider":"email","providers":["email"]}';
  ga jsonb:='{"provider":"google","providers":["google"]}';
  i integer;
begin
  if has_function_privilege('anon','public.record_registration_check(text,text,text)','execute') or
     has_function_privilege('authenticated','public.record_registration_check(text,text,text)','execute') or
     has_table_privilege('authenticated','private.registration_checks','insert') then raise exception 'Client can issue receipt';end if;
  for i in 1..9 loop
    if i=3 then
      set local role service_role;
      perform public.record_registration_check(mail,'email',proof);
      perform public.record_registration_check(g,'google',proof);
      reset role;
    end if;
    if i=8 then update private.registration_checks set checked_at=now()-interval '8 min' where email_key=sha256(convert_to(g,'UTF8')); end if;
    begin
      insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data)
        values(gen_random_uuid(),case when i in (2,5,6,7,8) then g when i=4 then 'other-'||mail else mail end,
           case when i in (2,5,6,7,8) then ga else a end,
           case i when 1 then m when 2 then gm when 3 then '{"adult":true}'::jsonb when 4 then m when 5 then gm-'email_verified'
           when 6 then gm-'iss' when 7 then gm||jsonb_build_object('email',mail) when 8 then gm else jsonb_build_object('converge_signup_ticket',repeat('b',64)) end);
      raise exception 'Unexpected admission at %',i;
    exception when raise_exception then if sqlerrm <> 'Complete registration on Converge' then raise;end if;end;
  end loop;
  insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values(uid,mail,a,m);
  if not exists(select from auth.users where id=uid and not(raw_user_meta_data ? 'converge_signup_ticket') and raw_app_meta_data ? 'converge_adult_declared_at') then raise exception 'No email receipt';end if;
  update auth.users set last_sign_in_at=clock_timestamp() where id=uid;
  update auth.users set email='moved-'||mail where id=uid;
  begin
    insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values(gen_random_uuid(),mail,a,m);
    raise exception 'Replay accepted';
  exception when raise_exception then if sqlerrm <> 'Complete registration on Converge' then raise;end if;end;
  perform public.record_registration_check(g,'google',proof);
  insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values(gen_random_uuid(),g,ga,gm);
  if not exists(select from auth.users where email=g and raw_app_meta_data ? 'converge_adult_declared_at') then raise exception 'No Google receipt';end if;
end
$checks$;
rollback;
