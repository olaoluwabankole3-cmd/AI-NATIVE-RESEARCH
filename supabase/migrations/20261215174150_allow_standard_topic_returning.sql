-- The topic form issues INSERT ... RETURNING. A STABLE helper cannot re-read
-- the new row in that same statement. Use the row's own flag for ordinary
-- topics, matching the first branch of the existing privacy predicate.
-- The separate community visibility policy must still pass.
SET LOCAL lock_timeout = '2s';
DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy WHERE polrelid = 'public.topics'::regclass
    AND polname = 'topic_privacy_read' AND polcmd = 'r' AND NOT polpermissive
    AND pg_get_expr(polqual,polrelid) = 'converge_policy.topic_privacy_allows(id)'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_proc WHERE oid='converge_policy.topic_privacy_allows(uuid)'::regprocedure
    AND md5(replace(prosrc,chr(13),''))='2a6c7a99c473300a16d75374d8abf0d7'
  ) THEN RAISE EXCEPTION 'Review current topic visibility rules before applying'; END IF;
END
$guard$;
ALTER POLICY topic_privacy_read ON public.topics
  USING (NOT requires_approval OR converge_policy.topic_privacy_allows(id));
