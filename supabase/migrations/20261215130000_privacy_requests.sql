-- Review in staging first. No public or client-side grants to review requests.
create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('access','correction','export','deletion','objection','guardian_review','guardian_withdrawal','unsubscribe')),
  submitted_at timestamptz not null default now(),
  status text not null default 'pending' check(status in ('pending','in_review','closed'))
);
create unique index privacy_requests_open on public.privacy_requests(requester,kind) where status <> 'closed';
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from public, anon, authenticated;
grant insert(kind), select(kind,submitted_at,status,requester) on public.privacy_requests to authenticated;
create policy request_own on public.privacy_requests for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'pending');
create policy read_own on public.privacy_requests for select to authenticated
  using (requester = (select auth.uid()));

-- Existing users retain their chosen visibility. New users choose what to publish.
alter table public.profiles alter column profile_visibility set default 'private';
create or replace function public.handle_new_user_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, profile_visibility)
    values (new.id, 'New member', 'private') on conflict (id) do nothing;
  return new;
end;
$$;

-- Opt-outs are immediately effective, independent of manual request handling.
create table public.email_suppressions (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  opted_out_at timestamptz not null default now()
);
alter table public.email_suppressions enable row level security;
revoke all on public.email_suppressions from public, anon, authenticated;
grant insert(user_id) on public.email_suppressions to authenticated;
create policy suppress_own on public.email_suppressions for insert to authenticated
  with check (user_id = (select auth.uid()));
grant select, insert on public.email_suppressions to service_role;
grant select, update(status) on public.privacy_requests to service_role;
