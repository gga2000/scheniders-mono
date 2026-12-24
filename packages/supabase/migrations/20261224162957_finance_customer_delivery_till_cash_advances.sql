-- Finances counts five things right (money audit, 24 Dec 2026).
--  1. Delivery the customer paid. The courier collects price + delivery_fee and
--     keeps its charge; the order's price has no delivery in it. Taking the whole
--     charge off profit made every order of a shop that charges delivery look
--     that much poorer. The fee the customer paid now comes off the charge, on
--     orders whose charge is known (a Prime parcel or a confirmed payment file).
--     Where no charge is known, nothing is added: the courier may have kept it.
--  2. An order already paid to the shop ('paid': till cash, a transfer) is not
--     money waiting with the courier.
--  3. A refund is a refund row. An original sale moved by hand to
--     refund_delivered is not in sales, so its price is not taken off again.
--  4. A salary advance is cash out on the day it is given; the payroll that
--     takes it off pays that much less. A carried shortfall is not new cash.
--
--  5. The trip that takes a refund to the customer. The refund already carries
--     the fee the customer was charged for it; when the courier charged another
--     amount, the difference is a delivery cost. Nothing counted it before.
--
-- Exact text edits of the live body, each found exactly once, so nothing else moves.
DO $mig$
DECLARE
  def text := pg_get_functiondef('public.finance_summary_core(uuid,date,date)'::regprocedure);
  edits text[][] := ARRAY[
    ARRAY[$a$SELECT o.id, COALESCE(o.price, 0) AS price, o.items, o.item_unit_costs,$a$,
          $b$SELECT o.id, COALESCE(o.price, 0) AS price, COALESCE(o.delivery_fee, 0) AS customer_fee, o.items, o.item_unit_costs,$b$],
    ARRAY[$a$COALESCE(o.payment_status = 'prepaid', false) AS prepaid$a$,
          $b$COALESCE(o.payment_status IN ('prepaid', 'paid'), false) AS prepaid$b$],
    ARRAY[$a$      AND o.status = 'refund_delivered'
      AND o.refund_paid_at >= w.ts_from$a$,
          $b$      AND COALESCE(o.is_return, false)
      AND o.status = 'refund_delivered'
      AND o.refund_paid_at >= w.ts_from$b$],
    ARRAY[$a$      AND pr.paid_at >= w.ts_from AND pr.paid_at < w.ts_to
  ),$a$,
          $b$      AND pr.paid_at >= w.ts_from AND pr.paid_at < w.ts_to
    UNION ALL
    -- An advance is cash out the day it is given; its payroll pays that much less.
    SELECT (sa.created_at AT TIME ZONE 'Asia/Baghdad')::date, COALESCE(sa.amount, 0)
    FROM public.salary_advances sa, w
    WHERE sa.tenant_id = _tenant_id AND sa.carried_from_payroll_id IS NULL
      AND sa.created_at >= w.ts_from AND sa.created_at < w.ts_to
  ),$b$],
    ARRAY[$a$    SELECT s.id, s.price,
           COALESCE((SELECT sum(COALESCE(ps.shipment_charge, 0))$a$,
          $b$    SELECT s.id, s.day, s.price, s.customer_fee,
           COALESCE((SELECT sum(COALESCE(ps.shipment_charge, 0))$b$],
    ARRAY[$a$THEN GREATEST(COALESCE(fr.fee, 0), 0) ELSE 0 END AS fee,$a$,
          $b$THEN GREATEST(COALESCE(fr.fee, 0), 0) ELSE 0 END AS charge,$b$],
    ARRAY[$a$  sold_fee AS ($a$, $b$  sold_charge AS ($b$],
    ARRAY[$a$  money_split AS ($a$,
          $b$  sold_fee AS (
    -- What delivery cost the shop: the courier's charge less what the customer paid for it.
    SELECT sc.*, sc.charge - CASE WHEN sc.charge > 0 THEN sc.customer_fee ELSE 0 END AS fee
    FROM sold_charge sc
  ),
  customer_paid AS (
    SELECT sc.day, sum(sc.customer_fee) AS fee, count(*) AS orders
    FROM sold_charge sc
    WHERE sc.charge > 0 AND sc.customer_fee > 0
    GROUP BY sc.day
  ),
  refund_trips AS (
    -- The courier's charge for taking a refund to the customer, less the fee kept from that refund.
    SELECT (o.refund_paid_at AT TIME ZONE 'Asia/Baghdad')::date AS day,
           count(*) AS trips, sum(c.charge - COALESCE(o.delivery_fee, 0)) AS fee
    FROM public.orders o
    LEFT JOIN public.prime_shipments ps ON ps.order_id = o.id AND ps.tenant_id = _tenant_id
    LEFT JOIN file_rows fr ON fr.order_id = o.id
    CROSS JOIN LATERAL (
      SELECT CASE WHEN ps.order_id IS NULL THEN COALESCE(fr.fee, 0)
                  WHEN ps.shipment_status = 'FAILED_DELIVER_RETURNED_TO_SENDER' THEN 0
                  ELSE COALESCE(ps.shipment_charge, 0) END AS charge) c, w
    WHERE o.tenant_id = _tenant_id
      AND o.deleted_at IS NULL
      AND COALESCE(o.is_test, false) = false
      AND COALESCE(o.is_return, false)
      AND o.status = 'refund_delivered'
      AND o.refund_paid_at >= w.ts_from
      AND o.refund_paid_at < w.ts_to
      AND c.charge > 0
    GROUP BY 1
  ),
  money_split AS ($b$],
    ARRAY[$a$COALESCE(sum(si.amount - sf.price) FILTER (WHERE NOT sf.prepaid), 0) AS price_gap,$a$,
          $b$COALESCE(sum(si.amount - sf.price - sf.customer_fee) FILTER (WHERE NOT sf.prepaid), 0) AS price_gap,$b$],
    ARRAY[$a$WHERE NOT sf.prepaid AND si.amount <> sf.price) AS price_gap_orders,$a$,
          $b$WHERE NOT sf.prepaid AND si.amount <> sf.price + sf.customer_fee) AS price_gap_orders,$b$],
    ARRAY[$a$SELECT 'price', si.order_id, si.code, si.amount - sf.price$a$,
          $b$SELECT 'price', si.order_id, si.code, si.amount - sf.price - sf.customer_fee$b$],
    ARRAY[$a$WHERE NOT sf.prepaid AND si.amount <> sf.price
$a$,
          $b$WHERE NOT sf.prepaid AND si.amount <> sf.price + sf.customer_fee
$b$],
    ARRAY[$a$        'file_orders', (SELECT COALESCE(sum(orders), 0) FROM file_fee)),$a$,
          $b$        'file_orders', (SELECT COALESCE(sum(orders), 0) FROM file_fee),
        'customer_fee', (SELECT COALESCE(sum(fee), 0) FROM customer_paid),
        'customer_orders', (SELECT COALESCE(sum(orders), 0) FROM customer_paid),
        'refund_trip_fee', (SELECT COALESCE(sum(fee), 0) FROM refund_trips),
        'refund_trips', (SELECT COALESCE(sum(trips), 0) FROM refund_trips)),$b$],
    ARRAY[$a$'courier', COALESCE(pf.fee, 0) + COALESCE(prt.fee, 0),$a$,
          $b$'courier', COALESCE(pf.fee, 0) + COALESCE(prt.fee, 0) - COALESCE(cp.fee, 0) + COALESCE(rt.fee, 0),$b$],
    ARRAY[$a$              LEFT JOIN file_fee ff ON ff.day = d.day$a$,
          $b$              LEFT JOIN file_fee ff ON ff.day = d.day
              LEFT JOIN customer_paid cp ON cp.day = d.day
              LEFT JOIN refund_trips rt ON rt.day = d.day$b$]
  ];
  i int;
BEGIN
  FOR i IN 1 .. array_length(edits, 1) LOOP
    IF (length(def) - length(replace(def, edits[i][1], ''))) / length(edits[i][1]) <> 1 THEN
      RAISE EXCEPTION 'finance_summary_core: edit % not found exactly once', i;
    END IF;
    def := replace(def, edits[i][1], edits[i][2]);
  END LOOP;
  EXECUTE def;
END
$mig$;

REVOKE ALL ON FUNCTION public.finance_summary_core(uuid, date, date) FROM PUBLIC, anon, authenticated;
