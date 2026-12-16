-- Admin app, package 5 "All stores": every function's rights, written out.
--
-- 20261216050000_admin_all_stores.sql already took every one of these
-- functions from PUBLIC, anon and authenticated and gave it to the service
-- role, in the same transaction that made it, but in a loop
-- (EXECUTE format(...)) that the migration grant check
-- (apps/admin/lib/migration-function-grants.test.ts) cannot read. This file
-- says the same thing one line per signature, so the check sees it. Changes
-- nothing on live.
-- Rollback: none needed.

REVOKE ALL ON FUNCTION public.admin_order_group(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_order_group(text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_mask_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mask_phone(text) TO service_role;
REVOKE ALL ON FUNCTION public.admin_is_customer_shop(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_is_customer_shop(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_customers_rebuild(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customers_rebuild(text[]) TO service_role;
REVOKE ALL ON FUNCTION public.admin_shop_days_rebuild(uuid[], date[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_shop_days_rebuild(uuid[], date[]) TO service_role;
REVOKE ALL ON FUNCTION public.admin_all_stores_refresh(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_all_stores_refresh(boolean) TO service_role;
REVOKE ALL ON FUNCTION public.admin_range_start(text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_range_start(text, date) TO service_role;
REVOKE ALL ON FUNCTION public.admin_all_orders(uuid, text, text, text, text, timestamptz, uuid, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_all_orders(uuid, text, text, text, text, timestamptz, uuid, integer, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_all_orders_strip(uuid, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_all_orders_strip(uuid, text, text, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.admin_all_stores_shops() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_all_stores_shops() TO service_role;
REVOKE ALL ON FUNCTION public.admin_customers_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customers_summary() TO service_role;
REVOKE ALL ON FUNCTION public.admin_customers_list(text, text, uuid, text, text, boolean, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customers_list(text, text, uuid, text, text, boolean, integer, integer) TO service_role;
REVOKE ALL ON FUNCTION public.admin_customer_detail(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_detail(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_customer_phone_of(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_phone_of(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_is_super_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_is_super_admin(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_customer_reveal(uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_reveal(uuid, text, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_customer_same_person(uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_same_person(uuid, text, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_customer_same_person_undo(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_same_person_undo(uuid, text, uuid) TO service_role;
