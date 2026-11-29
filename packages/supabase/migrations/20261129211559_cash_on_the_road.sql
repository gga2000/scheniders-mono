-- Money on the road: one rule for Finances and Advanced Finances (audit E-01, E-10).
--
-- Advanced Finances «نقد قيد التحصيل · الآن» read every confirmed and
-- in-transit order at its price, so it counted parcels Prime has already
-- delivered (finance_summary_core's prime_held) or is bringing back, parcels a
-- confirmed courier payment already paid for, and «confirmed» orders that never
-- shipped. Finances' «طرود على الطريق» left all of those out. Both pages now
-- read this function, built on finance_summary_core's `transit` and `road`
-- CTEs (20261116215437 + 20261117000107) row for row:
--   * an order still in transit, not a return, a test or stock taken in person;
--   * not a Prime parcel Prime has delivered or is bringing back;
--   * not named in a courier payment file the shop confirmed;
--   * a «confirmed» order is not on the road until it ships, as in finance_summary_core;
--   * aged from the order's last real move into in_transit, else updated_at.
-- One difference, on purpose: a prepaid order (lib/order-money isPrepaid:
-- payment_status 'prepaid' or 'paid') has nothing left to collect, so it counts
-- 0 IQD while its parcel still counts (E-10). Every other parcel counts at its
-- price, the unit both pages count sales in.
--
-- The money Prime has collected on parcels it delivered and not paid out yet
-- is not on the road; it is returned beside it as prime_held, the same CTE as
-- finance_summary_core's prime_held, so Advanced Finances can still show it.
--
-- get_cash_on_the_road is gated exactly like get_finance_summary: a member of
-- the shop who is its admin or may see its finances, and closed while the bill
-- is unpaid. The row function behind it checks nobody and is kept from every
-- app role, like finance_summary_core.
--
-- Additive: two new functions, nothing existing changes.
-- Rollback: DROP FUNCTION public.get_cash_on_the_road(uuid);
--           DROP FUNCTION public.cash_on_the_road_core(uuid);

CREATE OR REPLACE FUNCTION public.cash_on_the_road_core(_tenant_id uuid)
RETURNS TABLE (id uuid, amount numeric, since timestamptz)
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH transit AS (
    SELECT o.id, COALESCE(o.price, 0) AS price,
           -- The customer paid the shop before delivery: the courier collects nothing.
           COALESCE(o.payment_status IN ('prepaid', 'paid'), false) AS prepaid,
           COALESCE(
             (SELECT max(h.changed_at) FROM public.order_status_history h
               WHERE h.order_id = o.id AND h.to_status = 'in_transit'
                 AND h.from_status IS DISTINCT FROM h.to_status),
             o.updated_at) AS since,
           ps.shipment_status AS prime_status
    FROM public.orders o
    LEFT JOIN public.prime_shipments ps
           ON ps.order_id = o.id AND ps.tenant_id = _tenant_id AND ps.cancelled_at IS NULL
    WHERE o.tenant_id = _tenant_id
      AND o.deleted_at IS NULL
      AND o.status = 'in_transit'
      AND COALESCE(o.is_return, false) = false
      AND COALESCE(o.is_test, false) = false
      AND o.take_kind IS NULL
  )
  -- Still out for delivery. A parcel Prime is bringing back is goods, not money,
  -- and one Prime has delivered is counted under prime_held. An order a
  -- confirmed courier payment already paid for is money in, not money out.
  SELECT t.id, CASE WHEN t.prepaid THEN 0 ELSE t.price END, t.since
  FROM transit t
  WHERE (t.prime_status IS NULL
     OR t.prime_status NOT IN ('FAILED_DELIVER_RETURNED_TO_SENDER', 'DELIVERED', 'PART_DELIVERED', 'DELIVERED_CHANGE_PRICE'))
    AND NOT EXISTS (SELECT 1 FROM public.delivery_import_items i
                      JOIN public.delivery_imports di ON di.id = i.import_id
                     WHERE i.order_id = t.id AND di.tenant_id = _tenant_id
                       AND di.status IN ('confirmed', 'completed'));
$function$;

REVOKE ALL ON FUNCTION public.cash_on_the_road_core(uuid) FROM PUBLIC, anon, authenticated;

-- {"in_transit": {count, amount}, "stuck": {count, amount}, "parcels": [{id, amount, since}],
--  "prime_held": {parcels, collected, fee}}
-- "stuck" is a parcel on the road 15 days or more: the same line as
-- finance_summary_core's cash.stuck and the orders page's stuck filter.
-- "prime_held" is finance_summary_core's cash.prime_held: parcels Prime
-- delivered and has not paid the shop for yet, what it collected on them and its fee.
CREATE OR REPLACE FUNCTION public.get_cash_on_the_road(_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF _tenant_id IS NULL THEN
        RAISE EXCEPTION 'tenant is required' USING ERRCODE = '22023';
    END IF;
    IF NOT (
        _tenant_id IN (SELECT public.get_user_tenant_ids())
        AND (public.is_tenant_admin(_tenant_id)
             OR public.has_tenant_permission(_tenant_id, 'system.financials.view'))
    ) THEN
        RAISE EXCEPTION 'not allowed to read this shop''s finances' USING ERRCODE = '42501';
    END IF;
    -- Finances are closed while the store's bill is unpaid (Fermi A1).
    IF EXISTS (SELECT 1 FROM public.tenant_billing_lock(_tenant_id)) THEN
        RAISE EXCEPTION 'this store is locked until its bill is paid' USING ERRCODE = 'PT402';
    END IF;
    RETURN (
        WITH prime_held AS (
          SELECT count(*) AS parcels,
                 COALESCE(sum(ps.receipt_amount_iqd), 0) AS collected,
                 COALESCE(sum(ps.shipment_charge), 0) AS fee
          FROM public.prime_shipments ps
          WHERE ps.tenant_id = _tenant_id
            AND ps.payment_id IS NULL
            AND ps.cancelled_at IS NULL
            AND ps.shipment_status IN ('DELIVERED', 'PART_DELIVERED', 'DELIVERED_CHANGE_PRICE')
        )
        SELECT jsonb_build_object(
            'in_transit', jsonb_build_object('count', count(*), 'amount', COALESCE(sum(r.amount), 0)),
            'stuck', jsonb_build_object(
                'count', count(*) FILTER (WHERE r.since <= now() - interval '15 days'),
                'amount', COALESCE(sum(r.amount) FILTER (WHERE r.since <= now() - interval '15 days'), 0)),
            'parcels', COALESCE(
                jsonb_agg(jsonb_build_object('id', r.id, 'amount', r.amount, 'since', r.since) ORDER BY r.since, r.id),
                '[]'::jsonb),
            'prime_held', (SELECT jsonb_build_object('parcels', parcels, 'collected', collected, 'fee', fee) FROM prime_held))
        FROM public.cash_on_the_road_core(_tenant_id) r
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_cash_on_the_road(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cash_on_the_road(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
