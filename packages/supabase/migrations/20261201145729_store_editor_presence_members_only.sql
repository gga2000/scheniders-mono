-- Security round 4 (TI-R4-04): the store editor's "who else has it open"
-- channel, presence:store-editor:<shop>, is for the shop's own members.
--
-- The editor (use-editor-co-editors.ts) joins this private channel to warn
-- two people off overwriting each other's draft. No realtime.messages policy
-- named it, so the answer rested on Realtime's default, not on a rule. Now a
-- rule says it: only an active member of the shop in the topic, with an
-- active profile, joins (reads) and announces itself (writes). A support
-- look is not a member, the same as the team channel (chat_presence_member)
-- and the order channel. The topic is parsed by an anchored full-uuid
-- pattern, so a look-alike is refused and never a cast error.

CREATE OR REPLACE FUNCTION public.realtime_editor_presence_allowed(p_topic text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1
          FROM public.tenant_members tm
          JOIN public.user_profiles up ON up.id = tm.user_id
         WHERE tm.tenant_id = (substring(p_topic FROM
               '^presence:store-editor:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$'))::uuid
           AND tm.user_id = auth.uid()
           AND tm.status = 'active'
           AND COALESCE(up.is_active, true)
    );
$function$;

REVOKE ALL ON FUNCTION public.realtime_editor_presence_allowed(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realtime_editor_presence_allowed(text) TO authenticated, service_role;

COMMENT ON FUNCTION public.realtime_editor_presence_allowed(text) IS
    'Whether the caller is an active member of the shop in a presence:store-editor:<id> topic. A support look is not a member (TI-R4-04).';

DROP POLICY IF EXISTS editor_presence_read  ON realtime.messages;
DROP POLICY IF EXISTS editor_presence_write ON realtime.messages;
CREATE POLICY editor_presence_read ON realtime.messages
    FOR SELECT TO authenticated
    USING (
        realtime.topic() LIKE 'presence:store-editor:%'
        AND public.realtime_editor_presence_allowed(realtime.topic())
    );
CREATE POLICY editor_presence_write ON realtime.messages
    FOR INSERT TO authenticated
    WITH CHECK (
        realtime.topic() LIKE 'presence:store-editor:%'
        AND public.realtime_editor_presence_allowed(realtime.topic())
    );
