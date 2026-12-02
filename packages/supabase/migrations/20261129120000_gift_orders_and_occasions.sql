-- Gifts template (T8): one buyer, another receiver.
--
-- orders: the customer on the order stays the SENDER (the buyer): every
-- confirmation call and WhatsApp keeps going to the order's own phone, so the
-- receiver hears nothing before the delivery. The receiver is stored apart and
-- is the delivery contact on the courier export and the label.
--   gift_message    the card text, plain text (escaped wherever it shows)
--   gift_anonymous  the card signs «من شخص يحبك» instead of the sender's name
--   gift_surprise   the shop confirms with the sender only (default on)
--   recipient_name / recipient_phone  who receives it
--   payer           'sender' (transfer first, nothing collected on delivery)
--                   or 'recipient' (the receiver pays on delivery)
-- Every column is nullable or defaulted, so no existing order changes. Row
-- access stays with the orders table's tenant RLS policies.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS gift_message text,
  ADD COLUMN IF NOT EXISTS gift_anonymous boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gift_surprise boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS recipient_name text,
  ADD COLUMN IF NOT EXISTS recipient_phone text,
  ADD COLUMN IF NOT EXISTS payer text;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payer_chk;
ALTER TABLE public.orders ADD CONSTRAINT orders_payer_chk CHECK (payer IS NULL OR payer IN ('sender', 'recipient'));
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_gift_message_len_chk;
ALTER TABLE public.orders ADD CONSTRAINT orders_gift_message_len_chk CHECK (gift_message IS NULL OR char_length(gift_message) <= 140);

COMMENT ON COLUMN public.orders.gift_message IS 'Gift card text (plain text, max 140).';
COMMENT ON COLUMN public.orders.gift_anonymous IS 'Card signs «من شخص يحبك» instead of the sender name.';
COMMENT ON COLUMN public.orders.gift_surprise IS 'Confirm with the sender only; nothing goes to the recipient before delivery.';
COMMENT ON COLUMN public.orders.recipient_name IS 'Gift receiver: the delivery contact on labels and courier exports.';
COMMENT ON COLUMN public.orders.recipient_phone IS 'Gift receiver phone (07XXXXXXXXX): courier only, never messaged.';
COMMENT ON COLUMN public.orders.payer IS 'Gift: sender (transfer first, collect 0) or recipient (pays on delivery).';

-- products: which occasions a gift fits (the occasion picker's ids, no new
-- table) and whether it can be added to any gift as an extra.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS occasions text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS gift_addon boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.occasions IS 'Gift occasions this product fits (occasion_picker ids).';
COMMENT ON COLUMN public.products.gift_addon IS 'Offered as an add-on in the gift flow.';

-- The storefront reads products as anon with a column allowlist.
GRANT SELECT (occasions, gift_addon) ON public.products TO anon, authenticated;
