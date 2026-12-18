-- The existing visibility policy permits public, signed-in members and self.
-- A second permissive SELECT policy allowed every authenticated viewer.
set local lock_timeout = '3s';
do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='profiles'
    and policyname='Profiles can be read according to visibility' and cmd='SELECT'
    and qual like '%profile_visibility%' and qual like '%auth.uid()%'
  ) then
    raise exception 'Missing visibility policy';
  end if;
end $$;
drop policy if exists "Authenticated users can view profiles" on public.profiles;
