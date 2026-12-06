-- Order drafts: a New order the merchant has not made yet, kept on the shop's
-- account so it opens on any computer and for any staff member who can add
-- orders. The New order dialog saves one when it closes with something typed
-- (X, click outside, Esc, «احفظه مسودة») and deletes it when the order is made
-- or thrown away. A draft nobody touched for 7 days is deleted by the
-- prune-order-drafts job below.
--
-- `draft` is the dialog's own form snapshot (apps/platform/lib/orders/
-- create-order-draft.ts, checked with Zod when it is read back). It never
-- reaches orders, stock, money or courier code: only the dialog reads it.

CREATE TABLE public.order_drafts (
    -- Made by the browser when the form starts, so saving the same form twice
    -- (a retry, a lost answer) updates one row instead of adding a second.
    id          uuid PRIMARY KEY,
    tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    created_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    draft       jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object' AND pg_column_size(draft) <= 65536),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.order_drafts IS
    'New orders saved before they were made (New order dialog). Shop staff with orders.create read and write them; deleted after 7 days untouched.';

CREATE INDEX order_drafts_tenant_updated_idx ON public.order_drafts (tenant_id, updated_at DESC);

-- Who and when come from the session, never from the browser.
CREATE OR REPLACE FUNCTION public.order_drafts_stamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- A runaway client cannot fill the table: 300 open drafts is far
        -- more than any shop keeps in 7 days.
        IF (SELECT count(*) FROM public.order_drafts d WHERE d.tenant_id = NEW.tenant_id) >= 300 THEN
            RAISE EXCEPTION 'order_drafts_full' USING ERRCODE = 'P0001';
        END IF;
        NEW.created_by := auth.uid();
        NEW.created_at := now();
    ELSE
        NEW.id := OLD.id;
        NEW.tenant_id := OLD.tenant_id;
        NEW.created_by := OLD.created_by;
        NEW.created_at := OLD.created_at;
    END IF;
    NEW.updated_by := auth.uid();
    NEW.updated_at := now();
    RETURN NEW;
END;
$function$;

CREATE TRIGGER order_drafts_stamp
    BEFORE INSERT OR UPDATE ON public.order_drafts
    FOR EACH ROW EXECUTE FUNCTION public.order_drafts_stamp();

ALTER TABLE public.order_drafts ENABLE ROW LEVEL SECURITY;

-- A draft is an order on its way in: the people who may add orders to this
-- shop see and change its drafts, nobody else (viewers, other shops).
CREATE POLICY "order_drafts_select" ON public.order_drafts
    FOR SELECT TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.create'));
CREATE POLICY "order_drafts_insert" ON public.order_drafts
    FOR INSERT TO authenticated
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.create'));
CREATE POLICY "order_drafts_update" ON public.order_drafts
    FOR UPDATE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.create'))
    WITH CHECK (public.has_tenant_permission(tenant_id, 'orders.create'));
CREATE POLICY "order_drafts_delete" ON public.order_drafts
    FOR DELETE TO authenticated
    USING (public.has_tenant_permission(tenant_id, 'orders.create'));

REVOKE ALL ON public.order_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.order_drafts TO authenticated;
GRANT INSERT (id, tenant_id, draft) ON public.order_drafts TO authenticated;
GRANT UPDATE (draft) ON public.order_drafts TO authenticated;
GRANT ALL ON public.order_drafts TO service_role;

-- Saves one form: adds the draft the first time, updates it after. Runs as
-- the caller, so the policies and column grants above still decide.
CREATE OR REPLACE FUNCTION public.save_order_draft(p_id uuid, p_tenant_id uuid, p_draft jsonb)
 RETURNS void
 LANGUAGE sql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    INSERT INTO public.order_drafts (id, tenant_id, draft)
    VALUES (p_id, p_tenant_id, p_draft)
    ON CONFLICT (id) DO UPDATE
        SET draft = EXCLUDED.draft
        WHERE public.order_drafts.tenant_id = EXCLUDED.tenant_id;
$function$;

REVOKE ALL ON FUNCTION public.save_order_draft(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_order_draft(uuid, uuid, jsonb) TO authenticated, service_role;

-- A draft untouched for 7 days is no longer the order in hand.
SELECT cron.schedule(
    'prune-order-drafts',
    '44 3 * * *',
    $$DELETE FROM public.order_drafts WHERE updated_at < now() - interval '7 days'$$
);
