-- Plans phase 2, round 7 (Ali, 2026-12-12: "Lock them as the map says"):
-- the Orders page.
--
-- One new switch, open on Team:
--     orders.pro   the Team extras on the Orders page: pinning orders, the
--                  warranty counter on delivered orders, and the order tools
--                  that get their lock next (duplicates, returns, history).
-- The filters, saved views and stage setup use orders.filters; bulk archive,
-- delete, postpone and bulk photo upload use orders.bulk; both are seeded
-- already. Taking, confirming, shipping and delivering orders never lock.
-- Mirror of packages/shared/src/plan-features.ts (plan-features.test.ts reads
-- the newest seed below and keeps the two lists equal).

INSERT INTO public.plan_features (feature_key, min_plan) VALUES
    ('whatsapp.auto', 'growth'),
    ('whatsapp.broadcast', 'growth'),
    ('shield.report', 'growth'),
    ('carts.recovery', 'growth'),
    ('offers', 'growth'),
    ('ads.meta', 'growth'),
    ('products.unlimited', 'growth'),
    ('products.pro', 'growth'),
    ('orders.filters', 'growth'),
    ('orders.bulk', 'growth'),
    ('orders.pro', 'growth'),
    ('orders.screenshots', 'growth'),
    ('customers.insights', 'growth'),
    ('store.growth', 'growth'),
    ('store.domain', 'growth'),
    ('store.languages', 'growth'),
    ('store.design', 'growth'),
    ('store.sections', 'growth'),
    ('store.looks', 'growth'),
    ('store.pages', 'growth'),
    ('store.discounts', 'growth'),
    ('analytics.history', 'growth'),
    ('reports.full', 'growth'),
    ('finance.profit', 'growth'),
    ('expenses.pro', 'growth'),
    ('team.roles', 'growth'),
    ('team.activity', 'growth'),
    ('team.chat', 'growth'),
    ('payroll', 'growth'),
    ('prime.reports', 'growth'),
    ('prime.statements', 'growth'),
    ('bots.staff', 'growth'),
    ('vault.cloud', 'growth'),
    ('claude.mcp', 'professional'),
    ('store.versions', 'professional'),
    ('price.tests', 'professional'),
    ('loyalty.referrals', 'professional'),
    ('finance.full', 'professional'),
    ('team.performance', 'professional'),
    ('stock.pro', 'professional'),
    ('permissions.custom', 'professional'),
    ('store.css', 'professional'),
    ('ads.pro', 'professional'),
    ('analytics.pro', 'professional')
ON CONFLICT (feature_key) DO UPDATE SET min_plan = EXCLUDED.min_plan;
