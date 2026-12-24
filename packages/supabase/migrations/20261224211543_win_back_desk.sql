-- «رجّع زباينك» (Customers > win-back): 20 quiet customers a day, each with a
-- ready message a person sends from the shop's own WhatsApp. Fermi sends
-- nothing itself and nothing is charged; these tables only remember who was
-- messaged, so nobody gets a second message within 30 days, whoever on the
-- team opens the page.
--
-- Quiet: bought before (a delivered order) and no order for 60 days. Left out:
-- anyone who refused a parcel or asked for money back, blocked numbers, anyone
-- with an order still open, anyone messaged in the last 30 days, and for good
-- anyone marked "do not message again".

CREATE TABLE public.win_back_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    -- As mv_customer_metrics keys a customer: normalize_phone_for_search().
    customer_phone text NOT NULL,
    -- opened: the WhatsApp chat was opened with the message written.
    -- skipped: not today. stop: never again.
    action text NOT NULL CHECK (action IN ('opened', 'skipped', 'stop')),
    created_by uuid,
    created_by_name text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_win_back_messages_customer ON public.win_back_messages (tenant_id, customer_phone, created_at DESC);
CREATE INDEX idx_win_back_messages_recent ON public.win_back_messages (tenant_id, created_at DESC);

-- The shop's own words for the message; no row = Fermi's ready text.
CREATE TABLE public.win_back_wording (
    tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    message text NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 600),
    updated_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Read and written only by the functions below.
ALTER TABLE public.win_back_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.win_back_wording ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.win_back_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.win_back_wording FROM PUBLIC, anon, authenticated;

-- Refuses a caller who may not edit this shop's customers, and a shop whose plan does not open the tool.
CREATE FUNCTION public.win_back_allowed(p_tenant uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NOT public.has_tenant_permission(p_tenant, 'customers.edit') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    PERFORM public.require_plan_feature(p_tenant, 'whatsapp.broadcast');
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_allowed(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.win_back_today()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    c_goal constant integer := 20;
    v_tenant uuid := public.require_current_tenant();
    v_day timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad';
    v_opened integer;
    v_quiet integer;
    v_people jsonb;
    v_results jsonb;
BEGIN
    PERFORM public.win_back_allowed(v_tenant);
    SELECT count(DISTINCT customer_phone) INTO v_opened
      FROM public.win_back_messages
     WHERE tenant_id = v_tenant AND action = 'opened' AND created_at >= v_day;

    WITH quiet AS MATERIALIZED (
        SELECT m.customer_phone, m.completed_count, m.last_order_date
          FROM public.mv_customer_metrics m
         WHERE m.tenant_id = v_tenant
           AND m.last_order_date < now() - interval '60 days'
           AND m.completed_count > 0
           AND m.rejected_count = 0
           AND m.refund_count = 0
           AND m.customer_phone ~ '^7[0-9]{9}$'
           AND NOT EXISTS (SELECT 1 FROM public.blacklist b
                            WHERE b.tenant_id = v_tenant
                              AND public.normalize_phone_for_search(b.phone) = m.customer_phone)
           AND NOT EXISTS (SELECT 1 FROM public.customer_trust t
                            WHERE t.tenant_id = v_tenant AND t.trust_tier = 'blocked'
                              AND public.normalize_phone_for_search(t.phone) = m.customer_phone)
           AND NOT EXISTS (SELECT 1 FROM public.win_back_messages w
                            WHERE w.tenant_id = v_tenant AND w.customer_phone = m.customer_phone
                              AND (w.action = 'stop'
                                   OR (w.action = 'opened' AND w.created_at > now() - interval '30 days')
                                   OR (w.action = 'skipped' AND w.created_at >= v_day)))
    ), front AS (
        -- Bought twice or more first, then the most recently quiet. The customer
        -- numbers are refreshed on a timer, so the ones about to be shown are
        -- checked again on the orders themselves.
        SELECT * FROM quiet
         ORDER BY (completed_count > 1) DESC, last_order_date DESC, customer_phone
         LIMIT 200
    ), next_up AS (
        SELECT f.customer_phone, NULL::timestamptz AS opened_at, NULL::text AS opened_by
          FROM front f
         WHERE NOT EXISTS (
                SELECT 1 FROM public.orders o
                 WHERE o.tenant_id = v_tenant
                   AND public.normalize_phone_for_search(o.phone) = f.customer_phone
                   AND o.deleted_at IS NULL
                   AND NOT coalesce(o.is_test, false)
                   AND (o.created_at > now() - interval '60 days'
                        OR o.status IN ('new', 'contacted', 'confirmed', 'suspended', 'in_transit', 'return_pending')))
         ORDER BY (f.completed_count > 1) DESC, f.last_order_date DESC, f.customer_phone
         LIMIT greatest(c_goal - v_opened, 0)
    ), opened AS (
        SELECT DISTINCT ON (w.customer_phone) w.customer_phone, w.created_at AS opened_at, w.created_by_name AS opened_by
          FROM public.win_back_messages w
         WHERE w.tenant_id = v_tenant AND w.action = 'opened' AND w.created_at >= v_day
           AND NOT EXISTS (SELECT 1 FROM public.win_back_messages x
                            WHERE x.tenant_id = v_tenant AND x.customer_phone = w.customer_phone AND x.action = 'stop')
         ORDER BY w.customer_phone, w.created_at DESC
    ), people AS (
        SELECT p.*, m.latest_name, m.latest_governorate, m.completed_count, m.last_order_date, b.bought_at, b.item_name, b.product
          FROM (SELECT * FROM opened UNION ALL SELECT * FROM next_up) p
          JOIN public.mv_customer_metrics m ON m.tenant_id = v_tenant AND m.customer_phone = p.customer_phone
          -- What they took last: the first line of their latest delivered order,
          -- and the product itself while the shop can still sell it.
          LEFT JOIN LATERAL (
                SELECT o.created_at AS bought_at,
                       nullif(btrim(o.items -> 0 ->> 'name'), '') AS item_name,
                       (SELECT jsonb_build_object(
                                   'name', coalesce(nullif(btrim(pr.short_name), ''), nullif(btrim(pr.display_name), ''), pr.name),
                                   'image_url', pr.image_url)
                          FROM public.products pr
                         WHERE pr.tenant_id = v_tenant
                           AND pr.id::text = o.items -> 0 ->> 'product_id'
                           AND pr.status = 'active'
                           AND coalesce(pr.is_visible, true)
                           AND NOT coalesce(pr.is_archived, false)
                           AND NOT coalesce(pr.is_supply, false)
                           AND (coalesce(pr.made_to_order, false)
                                OR coalesce(pr.stock_quantity, 0) - coalesce(pr.reserved_quantity, 0) > 0)) AS product
                  FROM public.orders o
                 WHERE o.tenant_id = v_tenant
                   AND public.normalize_phone_for_search(o.phone) = p.customer_phone
                   AND o.deleted_at IS NULL
                   AND NOT coalesce(o.is_test, false)
                   AND NOT coalesce(o.is_return, false)
                   AND o.status IN ('delivered', 'completed')
                 ORDER BY o.created_at DESC
                 LIMIT 1) b ON true
    )
    SELECT (SELECT count(*) FROM quiet),
           coalesce(jsonb_agg(jsonb_build_object(
               'phone', customer_phone,
               'name', latest_name,
               'governorate', latest_governorate,
               'orders', completed_count,
               'bought_at', coalesce(bought_at, last_order_date),
               'item_name', item_name,
               'product', product,
               'opened_at', opened_at,
               'opened_by', opened_by
           ) ORDER BY (completed_count > 1) DESC, last_order_date DESC, customer_phone), '[]'::jsonb)
      INTO v_quiet, v_people
      FROM people;

    -- The last 28 days: messages, and the orders placed within 14 days of one.
    WITH sent AS (
        SELECT customer_phone, created_at
          FROM public.win_back_messages
         WHERE tenant_id = v_tenant AND action = 'opened' AND created_at > now() - interval '28 days'
    ), came AS (
        SELECT DISTINCT ON (o.id) o.id, s.customer_phone, o.price,
               3 - floor(extract(epoch FROM now() - o.created_at) / 604800)::integer AS week
          FROM sent s
          JOIN public.orders o
            ON o.tenant_id = v_tenant
           AND public.normalize_phone_for_search(o.phone) = s.customer_phone
           AND o.deleted_at IS NULL
           AND o.created_at > s.created_at
           AND o.created_at < s.created_at + interval '14 days'
         WHERE NOT coalesce(o.is_test, false)
           AND NOT coalesce(o.is_return, false)
           AND o.status NOT IN ('pending_checkout', 'cancelled', 'rejected', 'no_response')
         ORDER BY o.id
    ), firsts AS (
        SELECT customer_phone, min(week) AS week FROM came GROUP BY customer_phone
    )
    SELECT jsonb_build_object(
               'messages', (SELECT count(*) FROM sent),
               'returned', (SELECT count(*) FROM firsts),
               'sales', (SELECT coalesce(sum(price), 0) FROM came),
               'weeks', (SELECT jsonb_agg((SELECT count(*) FROM firsts f WHERE f.week = w.week) ORDER BY w.week)
                           FROM generate_series(0, 3) AS w(week)))
      INTO v_results;

    RETURN jsonb_build_object(
        'goal', c_goal,
        'opened', v_opened,
        'quiet_total', v_quiet,
        'message', (SELECT message FROM public.win_back_wording WHERE tenant_id = v_tenant),
        'people', v_people,
        'results', v_results);
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_today() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_today() TO authenticated;

-- Records what was done with one customer. Answers {state: 'saved'}, or, when
-- somebody already messaged them in the last 30 days, {state: 'already', by}
-- and when they asked for no more messages, {state: 'stopped'}: no second row.
CREATE FUNCTION public.win_back_mark(p_phone text, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_phone text := public.normalize_phone_for_search(p_phone);
    v_last public.win_back_messages%ROWTYPE;
BEGIN
    PERFORM public.win_back_allowed(v_tenant);
    IF p_action IS NULL OR p_action NOT IN ('opened', 'skipped', 'stop') THEN
        RAISE EXCEPTION 'unknown action' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.mv_customer_metrics m WHERE m.tenant_id = v_tenant AND m.customer_phone = v_phone) THEN
        RAISE EXCEPTION 'customer not found' USING ERRCODE = 'P0002';
    END IF;
    -- Two people on the team tapping the same customer at once: one goes first.
    PERFORM pg_advisory_xact_lock(hashtextextended('win_back:' || v_tenant::text || ':' || v_phone, 0));

    IF EXISTS (SELECT 1 FROM public.win_back_messages
                WHERE tenant_id = v_tenant AND customer_phone = v_phone AND action = 'stop') THEN
        RETURN jsonb_build_object('state', 'stopped');
    END IF;
    IF p_action = 'opened' THEN
        SELECT * INTO v_last FROM public.win_back_messages
         WHERE tenant_id = v_tenant AND customer_phone = v_phone AND action = 'opened'
           AND created_at > now() - interval '30 days'
         ORDER BY created_at DESC LIMIT 1;
        IF FOUND THEN
            RETURN jsonb_build_object('state', 'already', 'by', v_last.created_by_name);
        END IF;
    END IF;

    INSERT INTO public.win_back_messages (tenant_id, customer_phone, action, created_by, created_by_name)
    VALUES (v_tenant, v_phone, p_action, auth.uid(), public.order_event_actor_name(auth.uid()));
    RETURN jsonb_build_object('state', 'saved');
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_mark(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_mark(text, text) TO authenticated;

-- Takes back today's last mark on one customer; older marks stay.
CREATE FUNCTION public.win_back_undo(p_phone text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_phone text := public.normalize_phone_for_search(p_phone);
BEGIN
    PERFORM public.win_back_allowed(v_tenant);
    DELETE FROM public.win_back_messages
     WHERE id = (SELECT w.id FROM public.win_back_messages w
                  WHERE w.tenant_id = v_tenant AND w.customer_phone = v_phone
                    AND w.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') AT TIME ZONE 'Asia/Baghdad'
                  ORDER BY w.created_at DESC LIMIT 1);
    RETURN FOUND;
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_undo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_undo(text) TO authenticated;

-- Saves the shop's own message; an empty one goes back to Fermi's text.
CREATE FUNCTION public.win_back_save_message(p_message text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
BEGIN
    PERFORM public.win_back_allowed(v_tenant);
    IF nullif(btrim(p_message), '') IS NULL THEN
        DELETE FROM public.win_back_wording WHERE tenant_id = v_tenant;
    ELSE
        INSERT INTO public.win_back_wording (tenant_id, message, updated_by)
        VALUES (v_tenant, btrim(p_message), auth.uid())
        ON CONFLICT (tenant_id) DO UPDATE
            SET message = excluded.message, updated_by = excluded.updated_by, updated_at = now();
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_save_message(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_save_message(text) TO authenticated;
