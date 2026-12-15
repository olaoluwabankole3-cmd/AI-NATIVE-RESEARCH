-- Run atomically. Preserve the function OIDs already bound by RLS and storage policies.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '12s';

-- Refuse to patch an unexpected version of the application.
DO $guard$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.can_manage_community(uuid)', 'bac856b0820f727f5dd344e54abed499'),
    ('public.can_manage_organization_asset(text)', '339ab97ba933d91b3dc74714da383ea2'),
    ('public.is_organization_admin(uuid)', '03f26e917652f49e8816c7cde72ba2a8'),
    ('public.is_organization_owner(uuid)', '408418fc9e82da6530308f7899f37bb6'),
    ('public.topic_access_role(uuid)', '1abd8d7fef5fa81ddb89800fbda81aa3'),
    ('public.topic_privacy_allows(uuid)', '2a6c7a99c473300a16d75374d8abf0d7'),
    ('public.manage_organization_member(uuid,uuid,text)', 'dd35b9946c601017c7f9d30362738888'),
    ('public.pending_topic_requests(uuid)', 'd437c0a06d2abc8a5722e2e4cb339089'),
    ('public.private_topic_directory(uuid)', '2973039a4bd712bdbbc82d4e24171e88'),
    ('public.request_topic_access(uuid)', '71fd21fe9f121238622bb4a959164d27'),
    ('public.review_topic_access(uuid,uuid,boolean)', '001c9e473203bbe5078eb7ef7e87bebb'),
    ('public.set_topic_approval(uuid,boolean)', 'f5caa8991fd80758b78dfe6572ac941d')
  ) AS expected(signature, checksum) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc WHERE oid = to_regprocedure(r.signature)
        AND proowner = 'postgres'::regrole AND prosecdef
        AND md5(replace(prosrc,chr(13),'')) = r.checksum
    ) THEN RAISE EXCEPTION 'Review changed routine %', r.signature; END IF;
  END LOOP;
END
$guard$;

-- Do not add this schema to the Data API's exposed schemas.
CREATE SCHEMA converge_policy AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA converge_policy FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA converge_policy TO authenticated, service_role;
ALTER FUNCTION public.can_manage_community(uuid) SET SCHEMA converge_policy;
ALTER FUNCTION public.can_manage_organization_asset(text) SET SCHEMA converge_policy;
ALTER FUNCTION public.is_organization_admin(uuid) SET SCHEMA converge_policy;
ALTER FUNCTION public.is_organization_owner(uuid) SET SCHEMA converge_policy;
ALTER FUNCTION public.topic_access_role(uuid) SET SCHEMA converge_policy;
ALTER FUNCTION public.topic_privacy_allows(uuid) SET SCHEMA converge_policy;
-- Only the owner-executed membership procedure needs this internal predicate.
REVOKE EXECUTE ON FUNCTION converge_policy.is_organization_owner(uuid) FROM PUBLIC, anon, authenticated;

-- Rewrite only the schema qualifiers in known, checksum-verified function bodies.
DO $patch$
DECLARE sig text; ddl text; old_ddl text;
BEGIN
  FOREACH sig IN ARRAY ARRAY[
    'converge_policy.can_manage_organization_asset(text)',
    'public.manage_organization_member(uuid,uuid,text)',
    'public.pending_topic_requests(uuid)',
    'public.private_topic_directory(uuid)',
    'public.request_topic_access(uuid)',
    'public.review_topic_access(uuid,uuid,boolean)',
    'public.set_topic_approval(uuid,boolean)'
  ] LOOP
    old_ddl := pg_get_functiondef(sig::regprocedure);
    ddl := replace(old_ddl,'public.is_organization_admin(', 'converge_policy.is_organization_admin(');
    ddl := replace(ddl,'public.is_organization_owner(', 'converge_policy.is_organization_owner(');
    ddl := replace(ddl,'public.topic_access_role(', 'converge_policy.topic_access_role(');
    ddl := replace(ddl,'public.topic_privacy_allows(', 'converge_policy.topic_privacy_allows(');
    IF ddl = old_ddl THEN RAISE EXCEPTION 'Unexpected caller %', sig; END IF;
    EXECUTE ddl;
  END LOOP;
END
$patch$;

-- Topic calls use this exact named argument. The client entry point has no elevated rights.
CREATE FUNCTION public.topic_privacy_allows(p_topic uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT converge_policy.topic_privacy_allows(p_topic) $$;
REVOKE ALL ON FUNCTION public.topic_privacy_allows(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.topic_privacy_allows(uuid) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
