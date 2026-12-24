-- Money audit round 1, orders lane (OR-2): approving a Prime payment.
--
-- 1. A refund or a sale closed by the approval counts on the day Prime
--    finished the parcel (rows carry finished_at from Prime's own history;
--    without it, the day the link saw the parcel finish), not on the day
--    someone pressed Approve.
-- 2. An approved payment can be approved again for the parcels it left open
--    because they read as different at the time.
--
-- Same signature and grants. Still runs only when a person presses Approve;
-- no row is changed here.

CREATE OR REPLACE FUNCTION public.prime_approve_payment(
    p_tenant_id  uuid,
    p_payment_id bigint,
    p_user_id    uuid,
    p_changed_by text,
    p_amount     bigint,
    p_paid_at    timestamptz,
    p_rows       jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_import uuid;
    v_closed jsonb;
    v_total  integer := jsonb_array_length(p_rows);
    v_again  boolean;
BEGIN
    -- A payment approved earlier may still hold parcels that were left open
    -- because they read as different then. Approving it again closes those and
    -- keeps the one history record; every order already closed is untouched.
    SELECT id INTO v_import
      FROM delivery_imports
     WHERE tenant_id = p_tenant_id
       AND receipt_number = p_payment_id::text
       AND status IN ('confirmed', 'completed')
       AND raw_data->>'source' = 'prime_api'
     ORDER BY created_at DESC
     LIMIT 1
       FOR UPDATE;
    v_again := FOUND;

    IF v_again THEN
        UPDATE delivery_imports
           SET raw_data = raw_data || jsonb_build_object('rows', p_rows)
         WHERE id = v_import;
    ELSE
        INSERT INTO delivery_imports (
            tenant_id, receipt_number, payment_date, receiving_agent, total_orders, total_amount,
            status, imported_by, confirmed_by, confirmed_at, raw_data
        )
        VALUES (
            p_tenant_id, p_payment_id::text, coalesce(p_paid_at, now()), 'Prime', v_total, p_amount,
            'confirmed', p_user_id, p_user_id, now(),
            jsonb_build_object('source', 'prime_api', 'payment_id', p_payment_id, 'rows', p_rows)
        )
        RETURNING id INTO v_import;
    END IF;

    WITH target AS (
        SELECT o.id,
               o.status AS previous_status,
               CASE WHEN coalesce(o.is_return, false) THEN 'refund_delivered' ELSE 'completed' END AS new_status,
               -- The day Prime finished the parcel, not the day the payment is approved.
               coalesce(
                   (SELECT max((r->>'finished_at')::timestamptz)
                      FROM jsonb_array_elements(p_rows) r
                     WHERE r->>'order_id' = o.id::text),
                   (SELECT max(ps.status_changed_at)
                      FROM prime_shipments ps
                     WHERE ps.tenant_id = p_tenant_id
                       AND ps.order_id = o.id
                       AND ps.cancelled_at IS NULL
                       AND ps.shipment_status IN ('DELIVERED', 'PART_DELIVERED', 'DELIVERED_CHANGE_PRICE')),
                   now()) AS finished_at
          FROM orders o
         WHERE o.tenant_id = p_tenant_id
           AND o.status IN ('in_transit', 'delivered')
           AND o.deleted_at IS NULL
           AND o.id IN (
               SELECT (r->>'order_id')::uuid
                 FROM jsonb_array_elements(p_rows) r
                WHERE r->>'kind' = 'match' AND r->>'order_id' IS NOT NULL
           )
           FOR UPDATE OF o
    ), done AS (
        UPDATE orders o
           SET status = t.new_status,
               refund_paid_at = CASE WHEN t.new_status = 'refund_delivered' THEN t.finished_at ELSE o.refund_paid_at END,
               delivered_at = CASE WHEN t.new_status = 'completed' AND t.previous_status = 'in_transit'
                                   THEN t.finished_at ELSE o.delivered_at END,
               last_status_changed_by_name = p_changed_by
          FROM target t
         WHERE o.id = t.id
        RETURNING o.id, t.previous_status, t.new_status
    )
    SELECT coalesce(jsonb_object_agg(id::text, jsonb_build_object('from', previous_status, 'to', new_status)), '{}'::jsonb)
      INTO v_closed
      FROM done;

    -- Approved again: the rows closed now replace their «left alone» record.
    IF v_again THEN
        DELETE FROM delivery_import_items
         WHERE import_id = v_import
           AND tenant_id = p_tenant_id
           AND v_closed ? order_id::text;
    END IF;

    INSERT INTO delivery_import_items (
        tenant_id, import_id, order_id, pdf_row_number, pdf_shipment_number,
        pdf_amount, pdf_delivery_fee, pdf_net_amount, match_category, match_details,
        action, previous_status, new_status
    )
    SELECT p_tenant_id,
           v_import,
           (t.r->>'order_id')::uuid,
           t.ord::integer,
           t.r->>'case_id',
           (t.r->>'collect')::integer,
           (t.r->>'fee')::integer,
           (t.r->>'net')::integer,
           CASE t.r->>'kind' WHEN 'match' THEN 'clean' ELSE t.r->>'kind' END,
           jsonb_build_object('details', 'Prime payment ' || p_payment_id, 'diff', t.r->'diff'),
           CASE WHEN v_closed ? (t.r->>'order_id') THEN 'confirmed' ELSE 'skipped' END,
           coalesce(v_closed -> (t.r->>'order_id') ->> 'from', t.r->>'status'),
           v_closed -> (t.r->>'order_id') ->> 'to'
      FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS t(r, ord)
     WHERE NOT v_again OR v_closed ? (t.r->>'order_id');

    UPDATE delivery_imports
       SET processed_count = (SELECT count(*) FROM delivery_import_items i WHERE i.import_id = v_import AND i.action = 'confirmed'),
           skipped_count = (SELECT count(*) FROM delivery_import_items i WHERE i.import_id = v_import AND i.action <> 'confirmed')
     WHERE id = v_import;

    RETURN jsonb_build_object('import_id', v_import, 'completed', (SELECT count(*) FROM jsonb_object_keys(v_closed)));
END;
$$;
