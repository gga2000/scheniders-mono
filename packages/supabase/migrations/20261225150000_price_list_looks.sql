-- Thirteen more looks for a shop to send its price list in. The names are
-- PRICE_LIST_LOOKS in packages/shared/src/price-list.ts.
--
-- Rollback: move the lists that wear a new look back to one of the first
-- three, then put the check of 20261225114108 back.

SET LOCAL lock_timeout = '3s';

ALTER TABLE public.price_lists
    DROP CONSTRAINT price_lists_look_check,
    ADD CONSTRAINT price_lists_look_check CHECK (look IN (
        'shanasheel', 'menu', 'poster', 'hills', 'kashi', 'stamps', 'magazine', 'bow',
        'led', 'sadu', 'daftar', 'velvet', 'sufra', 'nights', 'brand', 'gallery'
    ));
