-- Offers phase 2: each order keeps the after-order offer clock it started with.
--
-- The checkout holds the WhatsApp confirmation for the longest open deal's
-- window_minutes, read at checkout. The upsell route used to re-read
-- window_minutes on every request, so a merchant who changed a deal's clock
-- on the Offers page while orders were open split the two: a longer clock
-- ended at the old time, a shorter one outlived nothing it promised.
-- The checkout now writes the window it held for; the route closes a deal at
-- the earlier of that and the deal's current window.
--
-- Written only by the storefront's service role. Not granted to
-- `authenticated` (orders SELECT is column-granted): the app never reads it.

alter table public.orders
  add column if not exists offer_window_minutes smallint
  check (offer_window_minutes is null or offer_window_minutes between 1 and 60);

comment on column public.orders.offer_window_minutes is
  'After-order offer clock (minutes) the checkout held the confirmation for; null = no deal was open. Storefront service role only.';
