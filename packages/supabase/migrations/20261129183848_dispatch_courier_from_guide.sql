-- The dispatch desk now reads who delivers a shop's orders from the shop's
-- own setting (app_settings key "dispatch"), which the setup guide's courier
-- stop writes from now on. Before this, the guide kept the pick only in the
-- person's guide record, so a shop that picked another company there still
-- got the Prime file. Copy those picks into the shop setting once.
--
-- Only "other" is copied: a missing setting already reads as Prime. A shop
-- that already has the setting keeps it. Written per shop (tenant_id), so it
-- stays inside each tenant; app_settings RLS is unchanged.
insert into public.app_settings (key, tenant_id, value, updated_at)
select distinct 'dispatch', p.tenant_id, jsonb_build_object('courier', 'other'), now()
from public.merchant_guide_progress p
where p.phases -> 'first_order' ->> 'courier' = 'other'
on conflict (key, tenant_id) do nothing;
