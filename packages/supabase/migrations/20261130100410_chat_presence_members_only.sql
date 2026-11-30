-- Security round 4 (30 Nov), D-05: the shop's team presence channel is for
-- the shop's own members, not for a support look.
--
-- realtime.messages chat_realtime_presence_read and _write allowed the topic
-- chat:tenant:<shop>:presence for any shop in get_user_tenant_ids(), and that
-- list holds the shop a support viewer is looking at. The merchant app keeps
-- a look-only window out of the channel (use-tenant-presence.ts, canJoin),
-- but the database still let a viewer join a channel it built by hand, show
-- up online in the shop's team chat and read who is online.
--
-- chat_presence_member(topic) answers true only for an active member of the
-- shop named in the topic, with an active profile: the member half of
-- get_user_tenant_ids(), without the look. Members join as before: the
-- topic is parsed by an anchored pattern of the full uuid shape (so a
-- look-alike such as 36 dashes is refused, never a cast error), and their membership is the
-- same rule. The other chat policies (conversations, my own inbox) are not
-- touched: a look reads no conversation it is not a member of
-- (chat_is_member).

CREATE OR REPLACE FUNCTION public.chat_presence_member(p_topic text)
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
               '^chat:tenant:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):presence$'))::uuid
           AND tm.user_id = auth.uid()
           AND tm.status = 'active'
           AND COALESCE(up.is_active, true)
    );
$function$;

REVOKE ALL ON FUNCTION public.chat_presence_member(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_presence_member(text) TO authenticated, service_role;

COMMENT ON FUNCTION public.chat_presence_member(text) IS
    'Whether the caller is an active member of the shop in a chat:tenant:<id>:presence topic. A support look is not a member (D-05).';

DROP POLICY IF EXISTS chat_realtime_presence_read  ON realtime.messages;
DROP POLICY IF EXISTS chat_realtime_presence_write ON realtime.messages;
CREATE POLICY chat_realtime_presence_read ON realtime.messages
    FOR SELECT TO authenticated
    USING (
        realtime.topic() LIKE 'chat:tenant:%:presence'
        AND public.chat_presence_member(realtime.topic())
    );
CREATE POLICY chat_realtime_presence_write ON realtime.messages
    FOR INSERT TO authenticated
    WITH CHECK (
        realtime.topic() LIKE 'chat:tenant:%:presence'
        AND public.chat_presence_member(realtime.topic())
    );
