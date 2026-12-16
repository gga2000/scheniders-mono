-- Packing station (dispatch desk, round 1): what was checked into the bag.
--
-- The desk printed labels and shipped a run in one click, so nothing recorded
-- whether the right product went into each parcel. One row here is one order
-- a packer handled at the packing station: packed (the product was confirmed
-- by its barcode, or by tapping its photo when it has none) or set aside
-- («ما أكدر أغلّفه», with the reason). Who and when come from the session.
--
-- Its own table, not columns on orders: orders is column-granted and read by
-- every screen, and a pack row is only read by the desk and its run history.
-- Undo deletes the row. Shipping never reads this table: an order with no
-- row still ships, and the desk shows it as not checked.

CREATE TABLE public.order_packs (
    order_id     uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
    tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    state        text NOT NULL CHECK (state IN ('packed', 'cannot')),
    -- How the product was confirmed: every line by barcode, or at least one by tapping its photo.
    verified     text CHECK (verified IN ('barcode', 'photo')),
    reason       text CHECK (reason IN ('out_of_stock', 'damaged', 'label_unreadable', 'other')),
    note         text CHECK (char_length(note) <= 200),
    -- Wrong products scanned for this order before the right one.
    wrong_scans  smallint NOT NULL DEFAULT 0 CHECK (wrong_scans BETWEEN 0 AND 99),
    packed_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    packed_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_packs_state_shape CHECK (
        (state = 'packed' AND verified IS NOT NULL AND reason IS NULL)
        OR (state = 'cannot' AND reason IS NOT NULL AND verified IS NULL)
    )
);

COMMENT ON TABLE public.order_packs IS
    'Packing station: one row per order a packer checked (packed) or set aside (cannot), with who and when. Shop staff with orders.edit read and write them.';

CREATE INDEX order_packs_tenant_packed_idx ON public.order_packs (tenant_id, packed_at DESC);
CREATE INDEX order_packs_packed_by_idx ON public.order_packs (packed_by);

-- Who and when come from the session; the shop comes from the order, never
-- from the browser, so a row can never sit under another shop's order.
CREATE OR REPLACE FUNCTION public.order_packs_stamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid;
BEGIN
    SELECT o.tenant_id INTO v_tenant FROM public.orders o WHERE o.id = NEW.order_id;
    IF v_tenant IS NULL OR v_tenant <> NEW.tenant_id THEN
        RAISE EXCEPTION 'order_pack_wrong_shop' USING ERRCODE = 'P0001';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        NEW.order_id := OLD.order_id;
        NEW.tenant_id := OLD.tenant_id;
    END IF;
    NEW.packed_by := auth.uid();
    NEW.packed_at := now();
    RETURN NEW;
END;
$function$;

CREATE TRIGGER order_packs_stamp
    BEFORE INSERT OR UPDATE ON public.order_packs
    FOR EACH ROW EXECUTE FUNCTION public.order_packs_stamp();

ALTER TABLE public.order_packs ENABLE ROW LEVEL SECURITY;

-- Packing is work on an order: the people who may edit this shop's orders
-- (the same people the phone-scanner pairing lets in) see and change it.
CREATE POLICY "order_packs_select" ON public.order_packs
    FOR SELECT TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.edit'));
CREATE POLICY "order_packs_insert" ON public.order_packs
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.edit'));
CREATE POLICY "order_packs_update" ON public.order_packs
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.edit'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.edit'));
CREATE POLICY "order_packs_delete" ON public.order_packs
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.edit'));

REVOKE ALL ON public.order_packs FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.order_packs TO authenticated;
GRANT INSERT (order_id, tenant_id, state, verified, reason, note, wrong_scans) ON public.order_packs TO authenticated;
GRANT UPDATE (state, verified, reason, note, wrong_scans) ON public.order_packs TO authenticated;
GRANT ALL ON public.order_packs TO service_role;

REVOKE ALL ON FUNCTION public.order_packs_stamp() FROM PUBLIC, anon, authenticated;

-- Saves one order's result: adds the row the first time, replaces it after
-- (packed after "cannot", or the other way). Runs as the caller, so the
-- policies and column grants above still decide.
CREATE OR REPLACE FUNCTION public.save_order_pack(
    p_order_id uuid,
    p_tenant_id uuid,
    p_state text,
    p_verified text DEFAULT NULL,
    p_reason text DEFAULT NULL,
    p_note text DEFAULT NULL,
    p_wrong_scans integer DEFAULT 0
)
 RETURNS void
 LANGUAGE sql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    INSERT INTO public.order_packs (order_id, tenant_id, state, verified, reason, note, wrong_scans)
    VALUES (p_order_id, p_tenant_id, p_state, p_verified, p_reason, NULLIF(btrim(p_note), ''), LEAST(GREATEST(COALESCE(p_wrong_scans, 0), 0), 99)::smallint)
    ON CONFLICT (order_id) DO UPDATE
        SET state = EXCLUDED.state,
            verified = EXCLUDED.verified,
            reason = EXCLUDED.reason,
            note = EXCLUDED.note,
            wrong_scans = EXCLUDED.wrong_scans
        WHERE public.order_packs.tenant_id = EXCLUDED.tenant_id;
$function$;

REVOKE ALL ON FUNCTION public.save_order_pack(uuid, uuid, text, text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_order_pack(uuid, uuid, text, text, text, text, integer) TO authenticated, service_role;
