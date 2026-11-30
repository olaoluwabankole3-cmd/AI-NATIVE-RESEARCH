-- Preserve existing call history and signaling; transport is assigned only by the server.
alter table public.voice_calls add column media_transport text not null default 'LEGACY' check(media_transport in ('LEGACY','SELF_HOSTED'));
create function public.start_self_hosted_personal_call(p_actor uuid,p_conversation uuid,p_kind text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_other uuid; v_id uuid;
begin
 if p_actor is null or p_kind is null or p_kind not in ('audio','video') then raise exception 'Invalid call request' using errcode='22023'; end if;
 select case when c.user_low_id=p_actor then c.user_high_id else c.user_low_id end into v_other
 from public.direct_conversations c where c.id=p_conversation and c.request_status='ACCEPTED' and p_actor in (c.user_low_id,c.user_high_id);
 if not found then raise exception 'Accepted private conversation required' using errcode='42501'; end if;
 -- Same locking order as the existing legacy start RPC, across both transports.
 perform pg_advisory_xact_lock(hashtext(least(p_actor,v_other)::text));
 perform pg_advisory_xact_lock(hashtext(greatest(p_actor,v_other)::text));
 if not exists(select 1 from public.direct_conversations c where c.id=p_conversation and c.request_status='ACCEPTED' and p_actor in (c.user_low_id,c.user_high_id) and v_other in (c.user_low_id,c.user_high_id))
 or exists(select 1 from public.user_blocks b where (b.blocker_id=p_actor and b.blocked_id=v_other) or (b.blocker_id=v_other and b.blocked_id=p_actor))
 then raise exception 'Calling unavailable' using errcode='42501'; end if;
 update public.voice_calls set status='missed',ended_at=now(),offer_sdp=null,answer_sdp=null
 where status='ringing' and ring_expires_at<now() and (p_actor in (caller_id,callee_id) or v_other in (caller_id,callee_id));
 update public.voice_calls set status='failed',ended_at=now(),offer_sdp=null,answer_sdp=null
 where status='active' and (caller_seen_at<now()-interval '75 seconds' or callee_seen_at is null or callee_seen_at<now()-interval '75 seconds')
 and (p_actor in (caller_id,callee_id) or v_other in (caller_id,callee_id));
 if (select count(*) from public.voice_calls where caller_id=p_actor and created_at>now()-interval '10 minutes')>=5
 or exists(select 1 from public.voice_calls where caller_id=p_actor and callee_id=v_other and created_at>now()-interval '30 seconds')
 or exists(select 1 from public.voice_calls where status in ('ringing','active') and (p_actor in (caller_id,callee_id) or v_other in (caller_id,callee_id)))
 then raise exception 'Call unavailable or rate limited' using errcode='55000'; end if;
 insert into public.voice_calls(conversation_id,caller_id,callee_id,call_type,media_transport)
 values(p_conversation,p_actor,v_other,p_kind,'SELF_HOSTED') returning id into v_id;
 return v_id;
end;
$$;
revoke all on function public.start_self_hosted_personal_call(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.start_self_hosted_personal_call(uuid,uuid,text) to service_role;
