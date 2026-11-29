-- Explicit owner opt-in and usage counters; no tutor conversations are stored.
create table public.training_tutor_settings(
 community_id uuid primary key references public.communities(id) on delete cascade,
 enabled boolean not null default false,
 allow_preview boolean not null default false,
 guidance text not null default '' check(char_length(guidance)<=2000),
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now()
);
create index training_tutor_settings_updated_by_idx on public.training_tutor_settings(updated_by);
create table public.training_tutor_usage(
 user_id uuid primary key references auth.users(id) on delete cascade,
 window_start timestamptz not null,
 request_count integer not null check(request_count between 1 and 10),
 last_request timestamptz not null
);
alter table public.training_tutor_settings enable row level security;
alter table public.training_tutor_usage enable row level security;
revoke all on public.training_tutor_settings,public.training_tutor_usage from public,anon,authenticated,service_role;
grant select,insert,update on public.training_tutor_settings,public.training_tutor_usage to service_role;
create function public.reserve_training_tutor_request(p_user_id uuid,p_community_id uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare now_at timestamptz:=clock_timestamp(); reserved uuid;
begin
 if not exists(select 1 from public.communities c join public.training_tutor_settings s on s.community_id=c.id
  where c.id=p_community_id and c.purpose='TRAINING' and c.visibility='PRIVATE' and s.enabled
  and (c.created_by=p_user_id or exists(select 1 from public.community_members m where m.community_id=c.id and m.user_id=p_user_id))
  and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_user_id)) then return false; end if;
 insert into public.training_tutor_usage as usage(user_id,window_start,request_count,last_request)
 values(p_user_id,now_at,1,now_at)
 on conflict(user_id) do update set
 window_start=case when usage.window_start<=now_at-interval '1 hour' then now_at else usage.window_start end,
 request_count=case when usage.window_start<=now_at-interval '1 hour' then 1 else usage.request_count+1 end,
 last_request=now_at
 where usage.last_request<=now_at-interval '15 seconds' and (usage.request_count<10 or usage.window_start<=now_at-interval '1 hour')
 returning user_id into reserved;
 return reserved is not null;
end;
$$;
revoke all on function public.reserve_training_tutor_request(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_training_tutor_request(uuid,uuid) to service_role;
