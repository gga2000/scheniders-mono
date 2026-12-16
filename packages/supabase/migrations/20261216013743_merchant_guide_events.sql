-- Merchant guide: a quiet record of the first time a person reaches each
-- step of the setup guide, so the team can see where new shops stop
-- (the 15 Dec onboarding audit found no such data at all).
--
-- One row per person, per store, per step: the first time only. The app
-- writes it without showing anything to the merchant. Staff read it with
-- the service role; a member can read and add only their own rows, never
-- change or delete them. The demo store writes rows like any shop: reports
-- leave it out through tenants.is_demo.

CREATE TABLE IF NOT EXISTS public.merchant_guide_events (
    tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    event text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id, event),
    CONSTRAINT merchant_guide_events_known CHECK (event IN (
        'story_seen', 'story_done', 'welcome_done',
        'shop_done', 'product_done', 'open_done',
        'basics_done', 'done_card_closed'
    ))
);

CREATE INDEX IF NOT EXISTS merchant_guide_events_user_idx
    ON public.merchant_guide_events (user_id);

ALTER TABLE public.merchant_guide_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS merchant_guide_events_select ON public.merchant_guide_events;
CREATE POLICY merchant_guide_events_select ON public.merchant_guide_events
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid())
           AND tenant_id IN (SELECT public.get_user_tenant_ids()));

DROP POLICY IF EXISTS merchant_guide_events_insert ON public.merchant_guide_events;
CREATE POLICY merchant_guide_events_insert ON public.merchant_guide_events
    FOR INSERT TO authenticated
    WITH CHECK (user_id = (SELECT auth.uid())
                AND tenant_id IN (SELECT public.get_user_tenant_ids()));

REVOKE ALL ON public.merchant_guide_events FROM anon, authenticated;
-- created_at is the database's clock: a member cannot send their own.
GRANT SELECT ON public.merchant_guide_events TO authenticated;
GRANT INSERT (tenant_id, user_id, event) ON public.merchant_guide_events TO authenticated;
