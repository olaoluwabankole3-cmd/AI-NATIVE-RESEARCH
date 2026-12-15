-- No alerts for existing rooms. Only the trusted call handler dispatches after
-- issuing a credential. Concurrent joins serialize on the room's UPDATE.
SET LOCAL lock_timeout = '2s';
ALTER TABLE public.topic_group_call_rooms ADD COLUMN notified_at timestamptz;
UPDATE public.topic_group_call_rooms SET notified_at=now() WHERE meeting_id IS NOT NULL;
ALTER TABLE public.notifications DROP CONSTRAINT notifications_notification_type_check,
  ADD CONSTRAINT notifications_notification_type_check CHECK (notification_type IN (
    'new_message','post_comment','post_like','connection_request','connection_accepted',
    'topic_reply','community_join_request','community_join_approved','community_join_rejected',
    'message_request_accepted','topic_call'
  )) NOT VALID;

CREATE FUNCTION public.notify_topic_call(p_topic uuid, p_meeting uuid)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE caller uuid; sent integer;
BEGIN
  UPDATE public.topic_group_call_rooms SET notified_at=now()
    WHERE topic_id=p_topic AND meeting_id=p_meeting AND notified_at IS NULL
    RETURNING created_by INTO caller;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Match community membership, bans and the approval rule used by topic calls.
  WITH topic AS (
    SELECT t.id,t.title,t.community_id,t.requires_approval,c.created_by AS owner_id
    FROM public.topics t JOIN public.communities c ON c.id=t.community_id
    WHERE t.id=p_topic
  ), candidates AS (
    SELECT m.user_id FROM public.community_members m JOIN topic t ON m.community_id=t.community_id
    UNION SELECT owner_id FROM topic
  ), eligible AS (
    SELECT u.user_id,t.title FROM candidates u CROSS JOIN topic t
    WHERE NOT EXISTS (SELECT 1 FROM public.community_bans b WHERE b.community_id=t.community_id AND b.user_id=u.user_id)
      AND (NOT t.requires_approval OR u.user_id=t.owner_id OR EXISTS (
        SELECT 1 FROM public.community_members m WHERE m.community_id=t.community_id
          AND m.user_id=u.user_id AND m.role::text IN ('OWNER','MODERATOR')
      ) OR EXISTS (
        SELECT 1 FROM public.topic_join_requests r WHERE r.topic_id=t.id AND r.user_id=u.user_id AND r.status='APPROVED'
      ))
  )
  INSERT INTO public.notifications(recipient_id,actor_id,notification_type,title,body,href,metadata)
  SELECT user_id,caller,'topic_call','Call started in ' || left(title,100),
         'Open the topic to check the call.', '/topics/' || p_topic,
         jsonb_build_object('topic_id',p_topic)
  FROM eligible e
  WHERE e.user_id<>caller AND EXISTS (SELECT 1 FROM eligible WHERE user_id=caller)
    AND NOT EXISTS (SELECT 1 FROM public.user_blocks b
      WHERE (b.blocker_id=caller AND b.blocked_id=e.user_id)
         OR (b.blocker_id=e.user_id AND b.blocked_id=caller));
  GET DIAGNOSTICS sent = ROW_COUNT;
  RETURN sent;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_topic_call(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.notify_topic_call(uuid,uuid) TO service_role;

-- A former member must not keep seeing private call notices after losing access.
CREATE POLICY topic_call_alert_visibility ON public.notifications AS RESTRICTIVE
FOR SELECT TO authenticated USING (
  notification_type <> 'topic_call' OR EXISTS (
    SELECT 1 FROM public.topics t JOIN public.communities c ON c.id=t.community_id
    WHERE t.id=(notifications.metadata->>'topic_id')::uuid
      AND (c.created_by=(SELECT auth.uid()) OR EXISTS (
        SELECT 1 FROM public.community_members m WHERE m.community_id=c.id AND m.user_id=(SELECT auth.uid())
      ))
      AND NOT EXISTS (SELECT 1 FROM public.community_bans b WHERE b.community_id=c.id AND b.user_id=(SELECT auth.uid()))
  )
);
NOTIFY pgrst,'reload schema';
