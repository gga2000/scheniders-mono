-- Plans phase 2, round 4 (Ali "go", 2026-12-11): Start's small allowances in
-- the store editor get their own switches, so each limit opens the upgrade
-- panel with its own words. All four open on Team:
--   store.sections  every section type (Start adds 20 basic ones; the page's
--                   own parts and the types already on the store stay open)
--   store.looks     every ready look in the store wizard (Start: one)
--   store.pages     more than 2 custom pages
--   store.discounts more than 1 discount code switched on at a time
-- What the store already has stays: pages, codes and sections over the limit
-- keep running and can be switched off or removed (freeze, never take away).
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
