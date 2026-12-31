-- Wholesale («الجملة»), round three, part 1 of 2: the shutter, a debt in steps,
-- what a debt lost to the dollar, and new goods.
--
-- Added to the books of rounds one and two:
--   * the shutter closes the goods on every shop's own page while the merchant
--     writes his new prices. The shop still sees its account and its lists; it
--     sees no price and sends no list. Only he lifts it: past the time he
--     promised, the page says «soon», never yesterday's prices;
--   * a debt can come down in weekly steps. The shop says yes on its page, or
--     the merchant says so for it. A plan moves no money and adds nothing to a
--     debt: it only says what is due and when, and while it is kept the debt in
--     it is not late;
--   * what a debt could buy on its day and can buy now, from the dollars he
--     wrote. It is only shown;
--   * new goods are told to the shops that buy that kind: they stand first on
--     their own pages for two weeks, each at its own price.

SET LOCAL lock_timeout = '4s';

-- 1. Tables -----------------------------------------------------------------------

ALTER TABLE public.wholesale_settings
    -- Down since, and the time the shops read. NULL = it is up.
    ADD COLUMN shut_at    timestamptz,
    ADD COLUMN shut_until timestamptz,
    ADD CONSTRAINT wholesale_settings_shut CHECK ((shut_at IS NULL) = (shut_until IS NULL));

-- A debt that comes down every week. What was paid since it was made is read
-- from the book, never kept here.
CREATE TABLE public.wholesale_plans (
    id         uuid PRIMARY KEY,
    tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    shop_id    uuid NOT NULL REFERENCES public.wholesale_shops(id) ON DELETE CASCADE,
    -- Its place in the book: the debts before it are in it, the payments after it pay it.
    seq        bigint NOT NULL DEFAULT nextval('public.wholesale_seq'),
    at         timestamptz NOT NULL DEFAULT now(),
    total      bigint NOT NULL CHECK (total > 0),
    step       bigint NOT NULL CHECK (step > 0),
    first_on   date NOT NULL,
    agreed_at  timestamptz,
    agreed_by  text CHECK (agreed_by IN ('me', 'shop')),
    closed_at  timestamptz,
    created_by uuid,
    CONSTRAINT wholesale_plans_step CHECK (step <= total),
    CONSTRAINT wholesale_plans_agreed CHECK ((agreed_at IS NULL) = (agreed_by IS NULL))
);
CREATE UNIQUE INDEX wholesale_plans_one ON public.wholesale_plans (shop_id) WHERE closed_at IS NULL;
CREATE INDEX wholesale_plans_tenant ON public.wholesale_plans (tenant_id) WHERE closed_at IS NULL;
CREATE INDEX wholesale_plans_shop ON public.wholesale_plans (shop_id);

-- New goods, and the shops that were told.
CREATE TABLE public.wholesale_fresh (
    id            uuid PRIMARY KEY,
    tenant_id     uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    at            timestamptz NOT NULL DEFAULT now(),
    -- [{product_id, variant_id}]
    goods         jsonb NOT NULL,
    taken_back_at timestamptz,
    created_by    uuid
);
CREATE INDEX wholesale_fresh_tenant ON public.wholesale_fresh (tenant_id, at);
CREATE TABLE public.wholesale_fresh_shops (
    fresh_id uuid NOT NULL REFERENCES public.wholesale_fresh(id) ON DELETE CASCADE,
    shop_id  uuid NOT NULL REFERENCES public.wholesale_shops(id) ON DELETE CASCADE,
    sent_on  date,
    PRIMARY KEY (fresh_id, shop_id)
);
CREATE INDEX wholesale_fresh_shops_shop ON public.wholesale_fresh_shops (shop_id);

ALTER TABLE public.wholesale_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_fresh ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_fresh_shops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wholesale_plans FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_fresh FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.wholesale_fresh_shops FROM PUBLIC, anon, authenticated;

-- 2. The shutter --------------------------------------------------------------------

-- Down until the time the shops will read, or up again (p_until NULL).
CREATE OR REPLACE FUNCTION public.wholesale_set_shutter(p_tenant_id uuid, p_until timestamptz DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_until <= now() OR p_until > now() + interval '3 days' THEN
        RAISE EXCEPTION 'until when' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.wholesale_settings (tenant_id) VALUES (p_tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
    UPDATE public.wholesale_settings
       SET shut_at = CASE WHEN p_until IS NOT NULL THEN coalesce(shut_at, now()) END, shut_until = p_until,
           updated_at = now(), updated_by = auth.uid()
     WHERE tenant_id = p_tenant_id;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_set_shutter(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_set_shutter(uuid, timestamptz) TO authenticated, service_role;

-- 3. A debt in steps ----------------------------------------------------------------

-- Every open plan and how it stands today. What pays it: the payments written
-- after it, but not the ones made with a new list, which are for that list. It
-- never asks for more than the shop still owes, so goods that came back count.
-- Late = a step whose day has passed. The same rule as planSteps() in
-- packages/shared/src/wholesale.ts.
CREATE OR REPLACE FUNCTION public.wholesale_plan_state(p_tenant_id uuid, p_shop_id uuid)
 RETURNS TABLE(shop_id uuid, id uuid, seq bigint, total bigint, step bigint, first_on date, agreed_on date, agreed_by text,
               still bigint, late bigint, next_on date, next_amount bigint, paid_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT p.shop_id, p.id, p.seq, p.total, p.step, p.first_on, (p.agreed_at AT TIME ZONE 'Asia/Baghdad')::date, p.agreed_by,
           x.still, greatest(x.due - x.done, 0),
           CASE WHEN x.still > 0 THEN p.first_on + 7 * (x.done / p.step)::integer END,
           CASE WHEN x.still > 0 THEN least(p.step * (x.done / p.step + 1), p.total) - x.done END,
           x.paid_on
      FROM public.wholesale_plans p
     CROSS JOIN LATERAL (
            SELECT coalesce(sum(public.wholesale_adds(m.kind, m.amount)), 0)::bigint AS balance,
                   coalesce(sum(m.amount) FILTER (WHERE m.kind = 'pay' AND m.paid_with IS NULL AND m.seq > p.seq), 0)::bigint AS paid,
                   max(m.day) FILTER (WHERE m.kind IN ('pay', 'back') AND m.seq > p.seq) AS paid_on
              FROM public.wholesale_moves m
             WHERE m.tenant_id = p_tenant_id AND m.shop_id = p.shop_id AND m.voided_at IS NULL
           ) b
     CROSS JOIN LATERAL (
            SELECT s.still, p.total - s.still AS done, b.paid_on,
                   least(p.total, p.step * greatest(0, (public.wholesale_today() - p.first_on + 6) / 7)) AS due
              FROM (SELECT greatest(least(p.total - b.paid, b.balance), 0) AS still) s
           ) x
     WHERE p.tenant_id = p_tenant_id AND p.closed_at IS NULL AND (p_shop_id IS NULL OR p.shop_id = p_shop_id);
$function$;
REVOKE ALL ON FUNCTION public.wholesale_plan_state(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_plan_state(uuid, uuid) TO service_role;

-- The plan as the pages read it. One that is paid stays in sight for a week.
CREATE OR REPLACE FUNCTION public.wholesale_plan_card(p_tenant_id uuid, p_shop_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT to_jsonb(s) - 'shop_id' - 'seq'
      FROM public.wholesale_plan_state(p_tenant_id, p_shop_id) s
     WHERE s.still > 0 OR s.paid_on > public.wholesale_today() - 7;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_plan_card(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_plan_card(uuid, uuid) TO service_role;

-- A new plan for all that a shop owes (p_total is the number he saw). It takes
-- the place of the one before it. p_agreed: the shop said yes to his face.
CREATE OR REPLACE FUNCTION public.wholesale_save_plan(p_tenant_id uuid, p_id uuid, p_shop_id uuid, p_total bigint, p_step bigint, p_first_on date, p_agreed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_balance bigint;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR p_total IS NULL OR p_total <= 0 OR p_step IS NULL OR p_step <= 0 OR p_step > p_total OR p_total > p_step * 104
       OR p_first_on IS NULL OR p_first_on NOT BETWEEN public.wholesale_today() AND public.wholesale_today() + 60 THEN
        RAISE EXCEPTION 'which steps' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM public.wholesale_shops s WHERE s.id = p_shop_id AND s.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    IF EXISTS (SELECT 1 FROM public.wholesale_plans p WHERE p.id = p_id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_plans p WHERE p.id = p_id AND p.shop_id = p_shop_id) THEN
            RAISE EXCEPTION 'plan not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    SELECT coalesce(sum(b.adds), 0) INTO v_balance FROM public.wholesale_book(p_tenant_id, p_shop_id) b;
    IF v_balance <> p_total THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    UPDATE public.wholesale_plans SET closed_at = now() WHERE shop_id = p_shop_id AND closed_at IS NULL;
    INSERT INTO public.wholesale_plans (id, tenant_id, shop_id, total, step, first_on, agreed_at, agreed_by, created_by)
    VALUES (p_id, p_tenant_id, p_shop_id, p_total, p_step, p_first_on, CASE WHEN p_agreed THEN now() END, CASE WHEN p_agreed THEN 'me' END, auth.uid());
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_plan(uuid, uuid, uuid, bigint, bigint, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_plan(uuid, uuid, uuid, bigint, bigint, date, boolean) TO authenticated, service_role;

-- The shop said yes to his face ('agree') and the way back ('wait'); he drops the
-- plan ('close') and the way back ('open'). The debt itself never moves.
CREATE OR REPLACE FUNCTION public.wholesale_mark_plan(p_tenant_id uuid, p_id uuid, p_what text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_shop uuid;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_what IS NULL OR p_what NOT IN ('agree', 'wait', 'close', 'open') THEN
        RAISE EXCEPTION 'unknown step' USING ERRCODE = '22023';
    END IF;
    SELECT p.shop_id INTO v_shop FROM public.wholesale_plans p WHERE p.id = p_id AND p.tenant_id = p_tenant_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'plan not found' USING ERRCODE = 'P0002';
    END IF;
    PERFORM 1 FROM public.wholesale_shops s WHERE s.id = v_shop FOR UPDATE;
    IF p_what = 'open' AND EXISTS (SELECT 1 FROM public.wholesale_plans p WHERE p.shop_id = v_shop AND p.closed_at IS NULL AND p.id <> p_id) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    UPDATE public.wholesale_plans p
       SET agreed_at = CASE p_what WHEN 'agree' THEN coalesce(p.agreed_at, now()) WHEN 'wait' THEN NULL ELSE p.agreed_at END,
           agreed_by = CASE p_what WHEN 'agree' THEN coalesce(p.agreed_by, 'me') WHEN 'wait' THEN NULL ELSE p.agreed_by END,
           closed_at = CASE p_what WHEN 'close' THEN coalesce(p.closed_at, now()) WHEN 'open' THEN NULL ELSE p.closed_at END
     WHERE p.id = p_id;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_mark_plan(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_mark_plan(uuid, uuid, text) TO authenticated, service_role;

-- The shop says yes on its own page, to the plan it is looking at.
CREATE OR REPLACE FUNCTION public.wholesale_link_plan(p_tenant_id uuid, p_code text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    s public.wholesale_shops%ROWTYPE;
    p public.wholesale_plans%ROWTYPE;
BEGIN
    SELECT * INTO s FROM public.wholesale_link_shop(p_tenant_id, p_code);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'closed');
    END IF;
    PERFORM 1 FROM public.wholesale_shops w WHERE w.id = s.id FOR UPDATE;
    SELECT * INTO p FROM public.wholesale_plans w WHERE w.id = p_id AND w.shop_id = s.id AND w.closed_at IS NULL;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'changed');
    END IF;
    IF p.agreed_at IS NULL THEN
        UPDATE public.wholesale_plans SET agreed_at = now(), agreed_by = 'shop' WHERE id = p.id;
        PERFORM public.wholesale_tell(s, 'wholesale.plan', 'wholesale_shop', s.id, jsonb_build_object('amount', p.step));
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_link_plan(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_link_plan(uuid, text, uuid) TO service_role;

-- A shop that says yes to the plan is news, not a job to do.
CREATE OR REPLACE FUNCTION public.wholesale_tell(p_shop public.wholesale_shops, p_type text, p_entity_type text, p_entity_id uuid, p_payload jsonb)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    INSERT INTO public.notifications (tenant_id, type, category, audience, actor_name, entity_type, entity_id, entity_label, payload, priority, group_key)
    VALUES (p_shop.tenant_id, p_type, 'finance', 'tenant', p_shop.name, p_entity_type, p_entity_id, p_shop.name,
            jsonb_build_object('shop_id', p_shop.id) || p_payload,
            CASE WHEN p_type IN ('wholesale.agreed', 'wholesale.plan') THEN 'normal' ELSE 'high' END, p_type || ':' || p_entity_id::text);
$function$;
REVOKE ALL ON FUNCTION public.wholesale_tell(public.wholesale_shops, text, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wholesale_tell(public.wholesale_shops, text, text, uuid, jsonb) TO service_role;

-- 4. What a debt lost to the dollar -------------------------------------------------

-- Every open debt with the dollar of its day: the last one he had written by
-- then, or his first one for a debt older than all of them. And what a piece
-- costs today, on average over what the shops took. Nothing here is written.
CREATE OR REPLACE FUNCTION public.wholesale_melt(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    RETURN (
        WITH rates AS MATERIALIZED (
            SELECT r.rate, r.seq, (r.at AT TIME ZONE 'Asia/Baghdad')::date AS day
              FROM public.wholesale_rates r WHERE r.tenant_id = p_tenant_id AND r.undone_at IS NULL
        ), taken AS (
            SELECT l.product_id, l.variant_id, sum(l.qty)::bigint AS pieces
              FROM public.wholesale_lines l
              JOIN public.wholesale_moves m ON m.id = l.move_id
             WHERE m.tenant_id = p_tenant_id AND m.kind IN ('list', 'sold') AND m.voided_at IS NULL AND l.product_id IS NOT NULL
             GROUP BY l.product_id, l.variant_id
        )
        SELECT jsonb_build_object(
            'today', public.wholesale_today(),
            'rate', (SELECT c.usd_rate FROM public.wholesale_settings c WHERE c.tenant_id = p_tenant_id),
            'rates_since', (SELECT min(r.day) FROM rates r),
            'piece_cost', (SELECT round(sum(i.cost * coalesce(t.pieces, 0)) / nullif(sum(t.pieces), 0))::integer
                             FROM public.wholesale_items(p_tenant_id) i
                             JOIN taken t ON t.product_id = i.product_id AND t.variant_id IS NOT DISTINCT FROM i.variant_id
                            WHERE i.cost > 0),
            'debts', (SELECT coalesce(jsonb_agg(jsonb_build_object('shop_id', b.shop_id, 'shop', s.name, 'day', b.day, 'owed', b.owed,
                                'rate', coalesce((SELECT r.rate FROM rates r WHERE r.day <= b.day ORDER BY r.seq DESC LIMIT 1),
                                                 (SELECT r.rate FROM rates r ORDER BY r.seq LIMIT 1))) ORDER BY b.day, b.seq), '[]'::jsonb)
                        FROM public.wholesale_book(p_tenant_id, NULL) b
                        JOIN public.wholesale_shops s ON s.id = b.shop_id
                       WHERE b.owed > 0)));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_melt(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_melt(uuid) TO authenticated, service_role;

-- 5. New goods --------------------------------------------------------------------

-- Before he sends: for each shop, how many pieces of that kind it took in half a
-- year (the same category or the same brand as the picked goods), its own price
-- of them if one was agreed, and its key. And the last time new goods were told.
CREATE OR REPLACE FUNCTION public.wholesale_fresh_open(p_tenant_id uuid, p_products uuid[] DEFAULT '{}')
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_write boolean := public.has_tenant_permission(p_tenant_id, 'system.financials.edit');
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.view') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_products IS NULL OR cardinality(p_products) > 100 THEN
        RAISE EXCEPTION 'which goods' USING ERRCODE = '22023';
    END IF;
    RETURN (
        WITH picked AS (
            SELECT p.id, p.category_id, nullif(lower(btrim(p.brand)), '') AS brand FROM public.products p WHERE p.tenant_id = p_tenant_id AND p.id = ANY (p_products)
        ), kind AS (
            SELECT p.id FROM public.products p
             WHERE p.tenant_id = p_tenant_id
               AND (p.category_id IN (SELECT k.category_id FROM picked k) OR lower(btrim(p.brand)) IN (SELECT k.brand FROM picked k) OR p.id IN (SELECT k.id FROM picked k))
        ), took AS (
            SELECT m.shop_id, sum(l.qty)::integer AS pieces
              FROM public.wholesale_moves m
              JOIN public.wholesale_lines l ON l.move_id = m.id
             WHERE m.tenant_id = p_tenant_id AND m.kind IN ('list', 'trial') AND m.voided_at IS NULL AND m.day > public.wholesale_today() - 180
               AND l.product_id IN (SELECT k.id FROM kind k)
             GROUP BY m.shop_id
        )
        SELECT jsonb_build_object(
            'shops', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'pieces', coalesce(t.pieces, 0),
                                'link', CASE WHEN s.link_code IS NULL THEN 'none' WHEN s.link_closed_at IS NULL THEN 'open' ELSE 'closed' END,
                                'link_code', CASE WHEN v_write AND s.link_closed_at IS NULL THEN s.link_code END,
                                'specials', (SELECT coalesce(jsonb_agg(jsonb_build_object('product_id', x.product_id, 'variant_id', x.variant_id, 'price', x.price)), '[]'::jsonb)
                                               FROM public.wholesale_specials(p_tenant_id, s.id) x WHERE x.product_id = ANY (p_products))) ORDER BY s.created_at, s.id), '[]'::jsonb)
                        FROM public.wholesale_shops s
                        LEFT JOIN took t ON t.shop_id = s.id
                       WHERE s.tenant_id = p_tenant_id AND s.archived_at IS NULL),
            'last', (SELECT jsonb_build_object('id', f.id, 'day', (f.at AT TIME ZONE 'Asia/Baghdad')::date, 'goods', f.goods,
                                'shops', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', w.shop_id, 'sent_on', w.sent_on)), '[]'::jsonb) FROM public.wholesale_fresh_shops w WHERE w.fresh_id = f.id))
                       FROM public.wholesale_fresh f
                      WHERE f.tenant_id = p_tenant_id AND f.taken_back_at IS NULL AND f.at > now() - interval '14 days'
                      ORDER BY f.at DESC LIMIT 1)));
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_fresh_open(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_fresh_open(uuid, uuid[]) TO authenticated, service_role;

-- New goods for these shops: from now on they stand first on their pages.
CREATE OR REPLACE FUNCTION public.wholesale_save_fresh(p_tenant_id uuid, p_id uuid, p_goods jsonb, p_shops uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_goods jsonb;
    v_added integer;
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_id IS NULL OR jsonb_typeof(p_goods) IS DISTINCT FROM 'array' OR jsonb_array_length(p_goods) NOT BETWEEN 1 AND 30
       OR p_shops IS NULL OR cardinality(p_shops) NOT BETWEEN 1 AND 1000 THEN
        RAISE EXCEPTION 'which goods, and for whom' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.wholesale_fresh f WHERE f.id = p_id) THEN
        IF NOT EXISTS (SELECT 1 FROM public.wholesale_fresh f WHERE f.id = p_id AND f.tenant_id = p_tenant_id) THEN
            RAISE EXCEPTION 'not found' USING ERRCODE = 'P0002';
        END IF;
        RETURN jsonb_build_object('ok', true, 'id', p_id);
    END IF;
    SELECT jsonb_agg(jsonb_build_object('product_id', i.product_id, 'variant_id', i.variant_id) ORDER BY e.place)
      INTO v_goods
      FROM jsonb_array_elements(p_goods) WITH ORDINALITY e(x, place)
      JOIN public.wholesale_items(p_tenant_id) i ON i.product_id = (e.x->>'product_id')::uuid AND i.variant_id IS NOT DISTINCT FROM nullif(e.x->>'variant_id', '')::uuid;
    IF coalesce(jsonb_array_length(v_goods), 0) <> jsonb_array_length(p_goods) THEN
        RAISE EXCEPTION 'one of the goods is not here' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.wholesale_fresh (id, tenant_id, goods, created_by) VALUES (p_id, p_tenant_id, v_goods, auth.uid());
    INSERT INTO public.wholesale_fresh_shops (fresh_id, shop_id)
    SELECT p_id, s.id FROM public.wholesale_shops s WHERE s.tenant_id = p_tenant_id AND s.id = ANY (p_shops) AND s.archived_at IS NULL;
    GET DIAGNOSTICS v_added = ROW_COUNT;
    IF v_added <> (SELECT count(DISTINCT x) FROM unnest(p_shops) x) THEN
        RAISE EXCEPTION 'one of the shops is not here' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_save_fresh(uuid, uuid, jsonb, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_save_fresh(uuid, uuid, jsonb, uuid[]) TO authenticated, service_role;

-- He sent the message to one of the shops ('sent'), or takes the new goods off
-- their pages ('back') and puts them there again ('again').
CREATE OR REPLACE FUNCTION public.wholesale_mark_fresh(p_tenant_id uuid, p_id uuid, p_what text, p_shop_id uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF public.has_tenant_permission(p_tenant_id, 'system.financials.edit') IS NOT TRUE OR NOT public.wholesale_is_open(p_tenant_id) THEN
        RAISE EXCEPTION 'not allowed to change this shop''s wholesale' USING ERRCODE = '42501';
    END IF;
    IF p_what IS NULL OR p_what NOT IN ('sent', 'back', 'again') OR (p_what = 'sent') <> (p_shop_id IS NOT NULL) THEN
        RAISE EXCEPTION 'unknown step' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM public.wholesale_fresh f WHERE f.id = p_id AND f.tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_what = 'sent' THEN
        UPDATE public.wholesale_fresh_shops SET sent_on = public.wholesale_today() WHERE fresh_id = p_id AND shop_id = p_shop_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
        END IF;
        -- Its page went with the message.
        UPDATE public.wholesale_shops SET link_sent_on = public.wholesale_today() WHERE id = p_shop_id AND link_code IS NOT NULL AND link_closed_at IS NULL;
    ELSE
        UPDATE public.wholesale_fresh SET taken_back_at = CASE p_what WHEN 'back' THEN now() END WHERE id = p_id;
    END IF;
    RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.wholesale_mark_fresh(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wholesale_mark_fresh(uuid, uuid, text, uuid) TO authenticated, service_role;
