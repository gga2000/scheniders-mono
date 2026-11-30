-- Security round 4 (30 Nov), D-05 follow-up: "who is viewing this order" is
-- for the shop's own members, not for a support look.
--
-- realtime.messages order_presence_read and _write let the topic
-- presence:<order id> through realtime_order_presence_allowed, which allowed
-- any order of a shop in get_user_tenant_ids(), and that list holds the shop
-- a support viewer is looking at. A viewer opening an order joined the
-- order's channel, showed up as a teammate viewing the order and read which
-- members had it open. The merchant app now keeps a look-only window out of
-- these channels (hooks/use-presence.ts, as use-tenant-presence's canJoin);
-- this is the database half, for a channel built by hand.
--
-- realtime_order_presence_allowed(topic) now answers true only for an active
-- member of the order's shop, with an active profile: the member half of
-- get_user_tenant_ids(), without the look. Members join as before. The id is
-- read with the full uuid shape, so a topic the policies' own pattern lets
-- through but that is no uuid (36 dashes) is refused instead of raising.
--
-- Backward compatible: the merchant app deployed today handles a refused
-- join quietly (CHANNEL_ERROR: no avatars, a log line in development only),
-- so the look still deployed sees the order without the viewers row.
-- Signature, language, security definer, search path and grants as live
-- (30 Nov, pg_get_functiondef and proacl: authenticated, service_role).

CREATE OR REPLACE FUNCTION public.realtime_order_presence_allowed(p_topic text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.orders o
      JOIN public.tenant_members tm ON tm.tenant_id = o.tenant_id
      JOIN public.user_profiles up ON up.id = tm.user_id
     WHERE o.id = (substring(p_topic FROM
               '^presence:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$'))::uuid
       AND tm.user_id = auth.uid()
       AND tm.status = 'active'
       AND COALESCE(up.is_active, true)
  );
$function$;

REVOKE ALL ON FUNCTION public.realtime_order_presence_allowed(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.realtime_order_presence_allowed(text) TO authenticated, service_role;

COMMENT ON FUNCTION public.realtime_order_presence_allowed(text) IS
    'Whether the caller is an active member of the shop that owns the order in a presence:<order id> topic. A support look is not a member (D-05).';
