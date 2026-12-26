-- Fixture for iraq-find-address.test.sql: the Iraq places tables, shaped like
-- live (25 Dec 2026), with a few real places in them.
-- NEVER run this against Supabase: run.sh loads it into a throwaway database.
CREATE SCHEMA extensions;
CREATE EXTENSION pg_trgm WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TABLE public.iraq_districts (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    governorate_code text NOT NULL,
    name_ar text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('qadha', 'municipality', 'area_cluster')));
CREATE TABLE public.iraq_locations (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    governorate_code text NOT NULL,
    district_id integer REFERENCES public.iraq_districts,
    name_ar text NOT NULL,
    is_active boolean NOT NULL DEFAULT true);
-- alias_key is generated on live, by the two functions the suite loads after
-- this file, so the test fills it.
CREATE TABLE public.iraq_location_aliases (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    location_id integer NOT NULL REFERENCES public.iraq_locations,
    alias_ar text NOT NULL,
    alias_key text);
GRANT SELECT ON public.iraq_districts, public.iraq_locations, public.iraq_location_aliases TO service_role;
