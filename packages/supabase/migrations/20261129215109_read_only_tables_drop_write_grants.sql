-- Security week (29 Nov): tables a browser may only read keep only their
-- read grant.
--
-- Supabase's default privileges give anon and authenticated every privilege
-- on each new table. These 19 tables have row level security on with only
-- SELECT policies, so a browser's insert was already refused and its update
-- or delete matched no row; the apps write them only through the service-role
-- client or SECURITY DEFINER functions. Their grants still allowed writes, and
-- TRUNCATE, REFERENCES, TRIGGER and MAINTAIN are not limited by row level
-- security at all. anon and authenticated now keep SELECT only;
-- service_role and the owner keep everything.
--
-- Checked live (29 Nov), read-only, before the change:
--   - each table has row level security on and only SELECT policies, and
--     anon or authenticated held INSERT, UPDATE or DELETE on it;
--   - the only SECURITY INVOKER functions that write any of them
--     (capture_abandoned_cart, capture_storefront_cart) are executable by
--     service_role only, so no browser role writes them as itself;
--   - every write in apps/ (abandoned-cart cron and checkout, access
--     requests, team invites and join, order deletion, Telegram webhook,
--     experiment and storefront events, referrals) uses the service-role
--     client.
--
-- The change refuses to run if one of them has since gained a policy for
-- anything but SELECT, or lost row level security: such a table needs its own
-- decision, because a write policy without its grant would stop working.

DO $check$
DECLARE
    _t text;
    _bad text;
BEGIN
    FOREACH _t IN ARRAY ARRAY[
        'abandoned_carts', 'access_requests', 'chat_message_edits', 'customer_points',
        'customer_points_ledger', 'customer_trust_audit_log', 'inventory_ledger',
        'order_deletion_log', 'order_merge_log', 'order_split_log', 'referral_codes',
        'referrals', 'shipping_export_log', 'store_config_experiment_events',
        'store_performance_audits', 'store_visual_baselines', 'storefront_events',
        'team_invites', 'telegram_pending_orders'
    ] LOOP
        IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = format('public.%I', _t)::regclass) THEN
            RAISE EXCEPTION 'public.% has row level security off: decide its grants on their own', _t;
        END IF;
        SELECT string_agg(format('%s (%s)', p.policyname, p.cmd), ', ') INTO _bad
          FROM pg_policies p
         WHERE p.schemaname = 'public' AND p.tablename = _t AND p.cmd <> 'SELECT';
        IF _bad IS NOT NULL THEN
            RAISE EXCEPTION 'public.% now has write policies (%): decide its grants on their own', _t, _bad;
        END IF;
    END LOOP;
END;
$check$;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON
    public.abandoned_carts,
    public.access_requests,
    public.chat_message_edits,
    public.customer_points,
    public.customer_points_ledger,
    public.customer_trust_audit_log,
    public.inventory_ledger,
    public.order_deletion_log,
    public.order_merge_log,
    public.order_split_log,
    public.referral_codes,
    public.referrals,
    public.shipping_export_log,
    public.store_config_experiment_events,
    public.store_performance_audits,
    public.store_visual_baselines,
    public.storefront_events,
    public.team_invites,
    public.telegram_pending_orders
FROM anon, authenticated;

-- MAINTAIN (VACUUM, ANALYZE, REINDEX, LOCK TABLE) exists from Postgres 17,
-- which the project runs; an older server has no such grant to take back.
DO $maintain$
BEGIN
    IF current_setting('server_version_num')::int >= 170000 THEN
        EXECUTE $revoke$
            REVOKE MAINTAIN ON
                public.abandoned_carts, public.access_requests, public.chat_message_edits,
                public.customer_points, public.customer_points_ledger, public.customer_trust_audit_log,
                public.inventory_ledger, public.order_deletion_log, public.order_merge_log,
                public.order_split_log, public.referral_codes, public.referrals,
                public.shipping_export_log, public.store_config_experiment_events,
                public.store_performance_audits, public.store_visual_baselines,
                public.storefront_events, public.team_invites, public.telegram_pending_orders
            FROM anon, authenticated
        $revoke$;
    END IF;
END;
$maintain$;
