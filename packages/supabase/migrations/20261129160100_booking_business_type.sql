-- Booking template (T10): «صالون أو عيادة» joins what a store can say it
-- sells at signup («شنو تبيع؟»). The first ticked type picks the content
-- pack, so a salon, barber or clinic gets the booking pack (times, not
-- parcels) instead of the neutral one.
--
-- Apply BEFORE the release that ships the booking business type: the signup
-- route writes 'booking' into tenants.business_types, which this CHECK must
-- allow. Widening the list changes no existing row.

ALTER TABLE public.tenants
  DROP CONSTRAINT IF EXISTS tenants_business_types_known;

-- The same list as BUSINESS_TYPE_IDS in apps/platform/lib/business-types.ts.
ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_business_types_known CHECK (
    business_types <@ ARRAY[
      'clothing', 'perfume', 'beauty', 'electronics', 'home', 'car',
      'toys', 'books', 'accessories', 'food', 'gifts', 'booking', 'other'
    ]::text[]
    AND cardinality(business_types) <= 13
  );
