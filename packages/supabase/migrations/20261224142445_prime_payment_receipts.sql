-- «وصلتني الفلوس»: the administrator's tick that the money of one Prime
-- payment is in the store's hands, with the day and the way it came.
--
-- Approving a payment (prime_approve_payment) says its numbers are right;
-- this says the cash arrived. It is a note about the payment only: it moves
-- no order, no wallet and no expense, and removing it deletes the row.

CREATE TABLE IF NOT EXISTS public.prime_payment_receipts (
    tenant_id      UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    payment_id     BIGINT NOT NULL,
    amount         BIGINT NOT NULL,
    method         TEXT NOT NULL CHECK (method IN ('cash', 'qi', 'transfer')),
    received_on    DATE NOT NULL,
    marked_by      UUID NOT NULL,
    marked_by_name TEXT,
    marked_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, payment_id)
);

COMMENT ON TABLE public.prime_payment_receipts IS 'Prime payments whose money the store says it has in hand. Written and read by the server only.';
COMMENT ON COLUMN public.prime_payment_receipts.amount IS 'What Prime paid (IQD), read from Prime when the tick was made.';
COMMENT ON COLUMN public.prime_payment_receipts.received_on IS 'The Baghdad day the money arrived, as the administrator said.';
COMMENT ON COLUMN public.prime_payment_receipts.marked_by IS 'The administrator who ticked it (auth user id; kept after the user is gone).';

ALTER TABLE public.prime_payment_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prime_payment_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prime_payment_receipts TO service_role;
