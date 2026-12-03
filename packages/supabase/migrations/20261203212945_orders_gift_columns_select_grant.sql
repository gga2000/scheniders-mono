-- P0 fix (3 Dec 2026): the merchant Orders page got 403 on every read.
--
-- public.orders hands authenticated a column-level SELECT grant (the margin
-- columns stay out, see 20261021090000 and order-columns.ts). Migration
-- 20261129120000_gift_orders_and_occasions added six gift columns but did not
-- grant SELECT on them, while ORDER_READ_COLUMNS / LIST_COLUMNS in the app
-- name them. A read that names a column outside the grant is refused whole
-- (42501), so every orders list for every shop came back 403 and the page
-- showed no orders.
--
-- Same rows as before: row access stays with the orders tenant RLS policies.
-- anon gets nothing, as for every other orders column.
GRANT SELECT (gift_message, gift_anonymous, gift_surprise, recipient_name, recipient_phone, payer)
  ON public.orders TO authenticated;
