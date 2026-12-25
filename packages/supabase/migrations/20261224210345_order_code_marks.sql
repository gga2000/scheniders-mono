-- The code or creator behind each order, for the mark on the order card, the
-- line in the order window and the Orders filter.
--
-- Read-only and additive. One row per order that came with a code or a link:
-- which one, whose it is, and the commission. A member without the finance
-- permission sees the code but not the creator or the commission, the same
-- line the creators page draws.
CREATE OR REPLACE FUNCTION public.order_code_marks(_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $function$
DECLARE
    _money boolean;
BEGIN
    IF _tenant_id IS NULL OR _tenant_id NOT IN (SELECT public.get_user_tenant_ids()) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    -- Most shops have no codes: the Orders page asks on every visit, so say so at once.
    IF NOT EXISTS (SELECT 1 FROM public.offer_codes c WHERE c.tenant_id = _tenant_id) THEN
        RETURN '[]'::jsonb;
    END IF;
    _money := public.has_tenant_permission(_tenant_id, 'system.financials.view');
    RETURN coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                   'order_id', m.order_id, 'code_id', m.code_id, 'code', m.code, 'label', m.label, 'kind', m.kind, 'batch_id', m.batch_id,
                   'partner_id', m.partner_id, 'partner_name', m.partner_name,
                   'outcome', m.outcome, 'own_order', m.own_order, 'commission', m.commission)
               ORDER BY m.placed_at DESC)
          FROM (
            SELECT co.order_id, co.placed_at, co.code_id, c.code, c.label, c.kind, c.batch_id, co.outcome,
                   CASE WHEN _money THEN co.partner_id END AS partner_id,
                   CASE WHEN _money THEN p.name END AS partner_name,
                   _money AND co.own_order AND co.partner_id IS NOT NULL AS own_order,
                   CASE WHEN _money AND co.partner_id IS NOT NULL THEN co.commission END AS commission
              FROM public.offer_code_orders(_tenant_id) co
              JOIN public.offer_codes c ON c.id = co.code_id AND c.tenant_id = _tenant_id
              LEFT JOIN public.offer_partners p ON p.id = co.partner_id AND p.tenant_id = _tenant_id
             ORDER BY co.placed_at DESC
             LIMIT 5000
          ) m
    ), '[]'::jsonb);
END;
$function$;
REVOKE ALL ON FUNCTION public.order_code_marks(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_code_marks(uuid) TO authenticated;
