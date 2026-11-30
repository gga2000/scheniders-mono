-- «Share with Fermi» (Ali's pick 1B, 2026-11-29): a shop can link a Meta ad
-- account it shared with Fermi's own business instead of pasting a token.
-- Such a row keeps no token of its own: the server reads it with Fermi's
-- system-user token (env META_PARTNER_ACCESS_TOKEN, lib/meta-ads-partner).
--
-- link_kind 'token'   = the shop pasted a token (every row so far).
-- link_kind 'partner' = shared with Fermi; access_token stays NULL.
--
-- A shared account belongs to one shop only: the server also refuses it while
-- any other shop links it, and the unique index closes the race.
--
-- The table stays service-role only (RLS on, no policies, no grants).

ALTER TABLE public.meta_ads_connections
    ADD COLUMN IF NOT EXISTS link_kind TEXT NOT NULL DEFAULT 'token';

ALTER TABLE public.meta_ads_connections
    DROP CONSTRAINT IF EXISTS meta_ads_connections_link_kind_check;
ALTER TABLE public.meta_ads_connections
    ADD CONSTRAINT meta_ads_connections_link_kind_check CHECK (link_kind IN ('token', 'partner'));

ALTER TABLE public.meta_ads_connections
    ALTER COLUMN access_token DROP NOT NULL;

ALTER TABLE public.meta_ads_connections
    DROP CONSTRAINT IF EXISTS meta_ads_connections_token_matches_kind;
ALTER TABLE public.meta_ads_connections
    ADD CONSTRAINT meta_ads_connections_token_matches_kind
    CHECK ((link_kind = 'token') = (access_token IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS meta_ads_connections_partner_account_once
    ON public.meta_ads_connections (ad_account_id)
    WHERE link_kind = 'partner';
