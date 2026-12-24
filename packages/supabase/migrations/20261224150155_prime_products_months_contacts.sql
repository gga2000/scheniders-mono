-- Prime page, round 4: which product comes back, six months side by side,
-- and the store's own numbers at Prime.
--
-- 1. prime_returns_products(): the store's Prime parcels of the last 30
--    Baghdad days per product. A parcel counts once for each product in it,
--    however many pieces it holds.
-- 2. prime_month_groups(): the parcels of the last six Baghdad months.
--    Both return Prime's own status and step, so the app reads the outcome
--    with the same rule as prime_returns_groups() (lib/prime/track).
--    SECURITY INVOKER: a member reads only their own store's rows (RLS on
--    prime_shipments and orders); p_tenant_id only narrows to the store in view.
-- 3. prime_contacts: the phone numbers the store keeps for its Prime branch,
--    pickup driver and accounts, and its wording of the pickup message.
--    Read and written by the server only.

CREATE OR REPLACE FUNCTION public.prime_returns_products(p_tenant_id UUID)
RETURNS TABLE (
    product_id      TEXT,
    product_name    TEXT,
    image_url       TEXT,
    shipment_status TEXT,
    step_code       TEXT,
    cancelled       BOOLEAN,
    reason          TEXT,
    parcels         INTEGER
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
    SELECT i.product_id,
           max(i.name),
           max(i.image_url),
           s.shipment_status,
           s.step_code,
           s.cancelled_at IS NOT NULL,
           COALESCE(CASE WHEN o.status = 'rejected' THEN NULLIF(btrim(o.rejection_reason), '') END, NULLIF(btrim(s.return_reason), '')),
           count(*)::INTEGER
    FROM public.prime_shipments s
    JOIN public.orders o ON o.id = s.order_id AND o.tenant_id = s.tenant_id
    CROSS JOIN LATERAL (
        SELECT e->>'product_id' AS product_id, max(e->>'name') AS name, max(NULLIF(e->>'image_url', '')) AS image_url
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END) e
        WHERE NULLIF(e->>'product_id', '') IS NOT NULL
        GROUP BY 1
    ) i
    WHERE s.tenant_id = p_tenant_id
      AND COALESCE(s.status_changed_at, s.sent_at) >= (date_trunc('day', now() AT TIME ZONE 'Asia/Baghdad') - INTERVAL '29 days') AT TIME ZONE 'Asia/Baghdad'
    GROUP BY 1, 4, 5, 6, 7;
$$;

REVOKE ALL ON FUNCTION public.prime_returns_products(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prime_returns_products(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.prime_month_groups(p_tenant_id UUID)
RETURNS TABLE (
    month           TEXT,
    shipment_status TEXT,
    step_code       TEXT,
    cancelled       BOOLEAN,
    parcels         INTEGER
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
    SELECT to_char(COALESCE(s.status_changed_at, s.sent_at) AT TIME ZONE 'Asia/Baghdad', 'YYYY-MM'),
           s.shipment_status,
           s.step_code,
           s.cancelled_at IS NOT NULL,
           count(*)::INTEGER
    FROM public.prime_shipments s
    WHERE s.tenant_id = p_tenant_id
      AND COALESCE(s.status_changed_at, s.sent_at) >= (date_trunc('month', now() AT TIME ZONE 'Asia/Baghdad') - INTERVAL '5 months') AT TIME ZONE 'Asia/Baghdad'
    GROUP BY 1, 2, 3, 4;
$$;

REVOKE ALL ON FUNCTION public.prime_month_groups(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prime_month_groups(UUID) TO authenticated;

CREATE TABLE IF NOT EXISTS public.prime_contacts (
    tenant_id      UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    contacts       JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(contacts) = 'array'),
    pickup_message TEXT CHECK (char_length(pickup_message) <= 1000),
    updated_by     UUID NOT NULL,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.prime_contacts IS 'The phone numbers a store keeps for Prime, and its pickup message. Written and read by the server only.';
COMMENT ON COLUMN public.prime_contacts.contacts IS 'Array of {name, phone}, in the order the store put them.';
COMMENT ON COLUMN public.prime_contacts.pickup_message IS 'The store''s own wording with {count}, {cash} and {shop}; null for the ready one.';

ALTER TABLE public.prime_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prime_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prime_contacts TO service_role;
