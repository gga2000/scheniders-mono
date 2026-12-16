-- Admin app, package 5 "All stores": the jobs that keep its summary tables
-- fresh (20261216050000_admin_all_stores.sql), and their first fill.
--
-- Every 10 minutes: only the orders changed since the last run. Once a night
-- (00:52 UTC = 03:52 Baghdad): everything again, which also drops the people
-- of orders that were removed for good (a deleted shop's orders).
-- Rollback: SELECT cron.unschedule('admin-all-stores-refresh');
--           SELECT cron.unschedule('admin-all-stores-rebuild');

SELECT public.admin_all_stores_refresh(true);

SELECT cron.schedule('admin-all-stores-refresh', '6-59/10 * * * *', 'SELECT public.admin_all_stores_refresh(false)');
SELECT cron.schedule('admin-all-stores-rebuild', '52 0 * * *', 'SELECT public.admin_all_stores_refresh(true)');
