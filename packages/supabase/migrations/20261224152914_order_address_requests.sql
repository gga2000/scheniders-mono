-- Prime page, round 5: ask the customer for the right address by a link.
--
-- One row per order that was asked. The token is the link's secret: whoever
-- holds it can see the shop's name and the order number, and leave an address
-- or a map pin. The answer never changes the order by itself: the team reads
-- it and saves it with the next attempt.
-- Written and read by the servers only (merchant app and store).
CREATE TABLE IF NOT EXISTS public.order_address_requests (
    order_id     UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
    tenant_id    UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    token        TEXT NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{24,64}$'),
    requested_by UUID NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL,
    address      TEXT CHECK (char_length(address) BETWEEN 1 AND 400),
    lat          DOUBLE PRECISION CHECK (lat BETWEEN -90 AND 90),
    lng          DOUBLE PRECISION CHECK (lng BETWEEN -180 AND 180),
    answered_at  TIMESTAMPTZ,
    CHECK ((lat IS NULL) = (lng IS NULL)),
    CHECK (answered_at IS NULL OR address IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS order_address_requests_tenant_idx
    ON public.order_address_requests (tenant_id, requested_at DESC);

COMMENT ON TABLE public.order_address_requests IS 'A link sent to a customer to fix the delivery address of one order, and the answer. Servers only.';

ALTER TABLE public.order_address_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_address_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_address_requests TO service_role;
