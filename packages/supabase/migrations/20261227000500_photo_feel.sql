-- How the AI's photos in a place are taken: `real`, as they are, or `pro`,
-- like a photographer's with lights (Ali, 26 Dec 2026). Every shop starts with
-- real, the ones that chose a look before this too.
ALTER TABLE public.photo_shop_looks
    ADD COLUMN IF NOT EXISTS feel text NOT NULL DEFAULT 'real' CHECK (feel IN ('real', 'pro'));
