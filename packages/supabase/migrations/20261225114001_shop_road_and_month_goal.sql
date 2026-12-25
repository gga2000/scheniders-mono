-- What a shop has become, and what it wants from its month.
--
-- 1) The stages of a shop, by its delivered orders: a stall, a cart, up to the
--    head of the merchants. A stage once reached is written down and stays: a
--    quiet month or a wave of returns takes nothing away.
CREATE TABLE IF NOT EXISTS public.store_stages (
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    stage      smallint NOT NULL CHECK (stage BETWEEN 1 AND 7),
    -- When the delivery that made it arrived.
    reached_at timestamptz NOT NULL,
    -- When Fermi first saw it: a shop that was already past it is told once, not every device for ever.
    noticed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, stage)
);

ALTER TABLE public.store_stages ENABLE ROW LEVEL SECURITY;

-- Read by the shop's members, written only by get_shop_road.
CREATE POLICY store_stages_select ON public.store_stages
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.store_stages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.store_stages TO authenticated;
GRANT ALL ON public.store_stages TO service_role;

-- 2) The road: delivered orders so far, every stage with the order that starts
--    it, and the day the shop got there. SECURITY DEFINER because it writes the
--    stage it finds; the check at its top is the whole gate.
--
--    A delivered order is one that is delivered or completed, on the day it was
--    (as in Finances): never deleted, a practice order, a return, a replacement
--    or stock handed out in person. Archived ones count: they were delivered.
CREATE OR REPLACE FUNCTION public.get_shop_road(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    c_steps constant integer[] := ARRAY[1, 25, 100, 500, 1000, 5000, 10000];
    v_delivered integer;
    v_reached   timestamptz[];
BEGIN
    IF p_tenant_id IS NULL OR p_tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'Unauthorized: not a member of this store' USING ERRCODE = '42501';
    END IF;

    SELECT count(*), array_agg(d.at ORDER BY d.nth) FILTER (WHERE d.nth = ANY (c_steps))
      INTO v_delivered, v_reached
    FROM (
        SELECT COALESCE(o.delivered_at, o.completed_at, now()) AS at,
               row_number() OVER (ORDER BY COALESCE(o.delivered_at, o.completed_at)) AS nth
        FROM public.orders o
        WHERE o.tenant_id = p_tenant_id
          AND o.status IN ('delivered', 'completed')
          AND o.deleted_at IS NULL
          AND NOT COALESCE(o.is_test, false)
          AND NOT COALESCE(o.is_return, false)
          AND NOT COALESCE(o.is_replacement, false)
          AND o.take_kind IS NULL
    ) d;

    IF COALESCE(cardinality(v_reached), 0) > (SELECT COALESCE(max(s.stage), 0) FROM public.store_stages s WHERE s.tenant_id = p_tenant_id) THEN
        INSERT INTO public.store_stages (tenant_id, stage, reached_at)
        SELECT p_tenant_id, r.stage, r.at
        FROM unnest(v_reached) WITH ORDINALITY AS r(at, stage)
        ON CONFLICT (tenant_id, stage) DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
        'delivered', v_delivered,
        'stages', (SELECT jsonb_agg(jsonb_build_object('at', step.at, 'reached_at', s.reached_at, 'noticed_at', s.noticed_at) ORDER BY step.stage)
                     FROM unnest(c_steps) WITH ORDINALITY AS step(at, stage)
                     LEFT JOIN public.store_stages s ON s.tenant_id = p_tenant_id AND s.stage = step.stage)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_shop_road(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_shop_road(uuid) TO authenticated;

-- 3) The month's goal, in orders or in sales. One for each shop, the same every
--    month. A goal in sales is money: only people who may see the shop's money
--    see it or set it.
CREATE TABLE IF NOT EXISTS public.store_month_goals (
    tenant_id  uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('orders', 'sales')),
    amount     bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT store_month_goals_amount_check CHECK (amount BETWEEN 1 AND CASE kind WHEN 'orders' THEN 100000 ELSE 100000000000 END)
);

ALTER TABLE public.store_month_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY store_month_goals_select ON public.store_month_goals
    FOR SELECT TO authenticated
    USING (tenant_id IN (SELECT public.get_user_tenant_ids())
           AND (kind = 'orders' OR public.can_view_dashboard_money(tenant_id)));

CREATE POLICY store_month_goals_insert ON public.store_month_goals
    FOR INSERT TO authenticated
    WITH CHECK (public.is_tenant_admin(tenant_id)
                AND (kind = 'orders' OR public.can_view_dashboard_money(tenant_id)));

CREATE POLICY store_month_goals_update ON public.store_month_goals
    FOR UPDATE TO authenticated
    USING (public.is_tenant_admin(tenant_id))
    WITH CHECK (public.is_tenant_admin(tenant_id)
                AND (kind = 'orders' OR public.can_view_dashboard_money(tenant_id)));

CREATE POLICY store_month_goals_delete ON public.store_month_goals
    FOR DELETE TO authenticated
    USING (public.is_tenant_admin(tenant_id));

REVOKE ALL ON public.store_month_goals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_month_goals TO authenticated;
GRANT ALL ON public.store_month_goals TO service_role;

COMMENT ON TABLE public.store_stages IS 'The stages a shop has reached by its delivered orders (1 stall to 7 head of the merchants). Written only by get_shop_road; never taken away.';
COMMENT ON FUNCTION public.get_shop_road(uuid) IS 'One shop''s delivered orders so far, and every stage: the order that starts it, when the shop reached it, and when that was first noticed. Writes down a stage it finds reached.';
COMMENT ON TABLE public.store_month_goals IS 'The goal a shop set for its month, in orders or in sales (IQD). One row per shop; no row = no goal. A sales goal is read only by people who may see the shop''s money.';
