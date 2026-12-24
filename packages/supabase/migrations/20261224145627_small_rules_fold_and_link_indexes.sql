-- Small rules asked once per order. A SET clause stops Postgres from folding a
-- SQL function into the query, so counting a store's trial orders was a function
-- call (two, nested) per order: 135 ms at 6,000 orders, 5 ms without. All three
-- run as the caller and name everything they use by schema, so the search path
-- never decides anything here. Rules unchanged.

CREATE OR REPLACE FUNCTION public.order_is_billable(o orders)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
    SELECT NOT coalesce(o.is_test, false)
       AND NOT coalesce(o.guide_practice, false)
       AND o.take_kind IS NULL
       AND o.till_session_id IS NULL
       AND o.status <> 'pending_checkout';
$function$;

CREATE OR REPLACE FUNCTION public.order_counts_for_trial(o orders)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
    SELECT public.order_is_billable(o)
       AND o.deleted_at IS NULL
       AND o.status IN ('confirmed', 'in_transit', 'delivered', 'completed', 'return_pending', 'refund_delivered');
$function$;

CREATE OR REPLACE FUNCTION public.admin_order_counts(_deleted_at timestamp with time zone, _status text, _is_test boolean, _guide_practice boolean, _take_kind text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
    SELECT _deleted_at IS NULL
       AND coalesce(_status <> 'pending_checkout', false)
       AND NOT coalesce(_is_test, false)
       AND NOT coalesce(_guide_practice, false)
       AND _take_kind IS NULL
$function$;

-- The nightly staff rebuild of every shop's days: 42 s -> 9 s at 500 shops
-- (the job stops at 120 s, and the whole rebuild was at 131 s). Same numbers.
CREATE OR REPLACE FUNCTION public.admin_shop_days_rebuild(_tenant_ids uuid[], _days date[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    DELETE FROM public.admin_shop_day_stats s
     USING (SELECT DISTINCT t, d FROM unnest(_tenant_ids, _days) AS u(t, d)) p
     WHERE s.tenant_id = p.t AND s.day = p.d;

    WITH pairs AS (
        SELECT x.tenant_id, x.day
          FROM (SELECT DISTINCT t AS tenant_id, d AS day FROM unnest(_tenant_ids, _days) AS u(t, d)) x
         WHERE x.tenant_id IN (SELECT s.id FROM (SELECT DISTINCT unnest(_tenant_ids) AS id) s
                                WHERE public.admin_is_customer_shop(s.id))
    ),
    -- Counted per status first, so each status is put in its group once per
    -- shop and day instead of nine times per order.
    by_status AS MATERIALIZED (
        SELECT p.tenant_id, p.day, x.gov, public.admin_order_group(x.status) AS g, x.n, x.returns, x.value
          FROM pairs p
         -- One shop's one day at a time, straight from the (shop, date) index.
         CROSS JOIN LATERAL (
            SELECT coalesce(o.governorate_code, '') AS gov, o.status,
                   count(*) AS n,
                   count(*) FILTER (WHERE coalesce(o.is_return, false)) AS returns,
                   sum(o.price) FILTER (WHERE NOT coalesce(o.is_return, false)) AS value
              FROM public.orders o
             WHERE o.tenant_id = p.tenant_id
               AND o.created_at >= (p.day::timestamp AT TIME ZONE 'Asia/Baghdad')
               AND o.created_at < ((p.day + 1)::timestamp AT TIME ZONE 'Asia/Baghdad')
               AND public.admin_order_counts(o.deleted_at, o.status, o.is_test, o.guide_practice, o.take_kind)
             GROUP BY 1, 2
         ) x
    )
    INSERT INTO public.admin_shop_day_stats
        (tenant_id, day, governorate_code, orders, value, returns, g_new, g_confirmed, g_courier,
         g_delivered, g_refused, g_cancelled, g_no_answer, g_on_hold, g_refunded)
    SELECT b.tenant_id, b.day, b.gov,
           sum(b.n - b.returns),
           coalesce(sum(b.value), 0)::bigint,
           sum(b.returns),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'new'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'confirmed'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'courier'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'delivered'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'refused'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'cancelled'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'no_answer'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'on_hold'), 0),
           coalesce(sum(b.n) FILTER (WHERE b.g = 'refunded'), 0)
      FROM by_status b
     GROUP BY b.tenant_id, b.day, b.gov;
END;
$function$;

-- Links between tables that had no index on the pointing side: deleting a
-- shop, person, product or group read each of these tables in full.
CREATE INDEX IF NOT EXISTS idx_admin_customer_order_keys_tenant_id ON public.admin_customer_order_keys (tenant_id);
CREATE INDEX IF NOT EXISTS idx_offer_events_actor_id ON public.offer_events (actor_id);
CREATE INDEX IF NOT EXISTS idx_offer_suggestion_dismissals_dismissed_by ON public.offer_suggestion_dismissals (dismissed_by);
CREATE INDEX IF NOT EXISTS idx_order_drafts_created_by ON public.order_drafts (created_by);
CREATE INDEX IF NOT EXISTS idx_order_drafts_updated_by ON public.order_drafts (updated_by);
CREATE INDEX IF NOT EXISTS idx_plan_change_log_undo_of ON public.plan_change_log (undo_of);
CREATE INDEX IF NOT EXISTS idx_plan_change_log_undone_by ON public.plan_change_log (undone_by);
CREATE INDEX IF NOT EXISTS idx_plan_price_history_change_id ON public.plan_price_history (change_id);
CREATE INDEX IF NOT EXISTS idx_post_purchase_offers_last_chance_product_id ON public.post_purchase_offers (last_chance_product_id);
CREATE INDEX IF NOT EXISTS idx_post_purchase_offers_offer_product_id ON public.post_purchase_offers (offer_product_id);
CREATE INDEX IF NOT EXISTS idx_price_test_orders_tenant_id ON public.price_test_orders (tenant_id);
CREATE INDEX IF NOT EXISTS idx_price_test_visitors_tenant_id ON public.price_test_visitors (tenant_id);
CREATE INDEX IF NOT EXISTS idx_prime_link_requests_approved_by ON public.prime_link_requests (approved_by);
CREATE INDEX IF NOT EXISTS idx_products_box_category_id ON public.products (box_category_id);
CREATE INDEX IF NOT EXISTS idx_shop_messages_test_tenant_id ON public.shop_messages (test_tenant_id);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_assigned_by ON public.staff_tasks (assigned_by);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_tenant_id ON public.staff_tasks (tenant_id);
CREATE INDEX IF NOT EXISTS idx_trial_reminder_log_key ON public.trial_reminder_log (key);
CREATE INDEX IF NOT EXISTS idx_wallet_topup_checks_claimed_by ON public.wallet_topup_checks (claimed_by);
CREATE INDEX IF NOT EXISTS idx_wallet_topup_checks_transfer_no_by ON public.wallet_topup_checks (transfer_no_by);
CREATE INDEX IF NOT EXISTS idx_wallet_topup_notes_admin_user_id ON public.wallet_topup_notes (admin_user_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_custom_templates_decided_by ON public.whatsapp_custom_templates (decided_by);
CREATE INDEX IF NOT EXISTS idx_whatsapp_custom_templates_requested_by ON public.whatsapp_custom_templates (requested_by);
CREATE INDEX IF NOT EXISTS idx_whatsapp_custom_templates_sent_to_meta_by ON public.whatsapp_custom_templates (sent_to_meta_by);
