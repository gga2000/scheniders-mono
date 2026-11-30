-- Security round 4 (30 Nov), R3-DB-04: SECURITY INVOKER functions in public
-- get a fixed search path, except five that must stay inlinable.
--
-- 19 invoker functions in public had no search_path setting (Supabase lint
-- 0011, function_search_path_mutable). Each one read names through the
-- caller's path. No definer function lacks one (live, 30 Nov), and a definer
-- caller's fixed path is what these inherit, so nothing could be hijacked
-- today; a fixed path keeps it that way for any later caller.
--
-- These 14 get search_path = '': every name in their bodies (live,
-- pg_get_functiondef, 30 Nov) is either schema-qualified (public.products,
-- public.product_categories, public.industries, public.compute_lead_tier,
-- public.compute_lead_predictions, public.normalize_phone,
-- public.calculate_lead_score) or a pg_catalog built-in (now, translate,
-- regexp_replace, substring, lower, initcap, replace, gen_random_uuid,
-- jsonb_array_elements, jsonb_array_length, jsonb_typeof, unnest, count, sum,
-- bool_and, greatest, round, pg_trigger_depth), and pg_catalog is always
-- searched. public.uuid_generate_v4 is our own wrapper of pg_catalog's
-- gen_random_uuid(), not the uuid-ossp one in extensions. Same answers: the
-- invoker-search-path behaviour suite runs each one under this path.
-- normalize_phone is plpgsql, which Postgres never inlines, so its
-- expression indexes (idx_orders_tenant_phone_key_live/_deleted,
-- idx_customer_trust_tenant_norm_phone) are matched as before; it is
-- immutable and gives the same answer, so they need no rebuild.
--
-- Five stay without a SET clause, on purpose, as their own migrations say:
-- a SET clause stops Postgres pasting a one-line SQL function into the
-- calling query, and every call then runs as a separate function call.
--   search_fold_arabic, search_fold_phone (20261116152931: orders search
--     ~185 -> ~80 ms; every name inside is pg_catalog-qualified);
--   tenant_effective_status (20261117102504: inlined on the order and
--     delivery paths);
--   value_tier_calc, risk_level_calc (inlined for every customer row of
--     get_paginated_customers, get_customer_dashboard_stats,
--     get_customer_reliability and cod_risk_signals).
-- Their bodies use only CASE, COALESCE, comparison and arithmetic on their
-- own arguments, all pg_catalog, and every caller is a definer function with
-- a fixed path. Lint 0011 keeps listing these five; that is accepted.
--
-- pg_net stays in public: it is not relocatable (pg_extension.extrelocatable
-- is false, live 30 Nov), so ALTER EXTENSION ... SET SCHEMA cannot move it;
-- moving it means dropping and re-creating it with its request queue.

ALTER FUNCTION public.uuid_generate_v4() SET search_path = '';
ALTER FUNCTION public.update_filter_preset_timestamp() SET search_path = '';
ALTER FUNCTION public.increment_order_version() SET search_path = '';
ALTER FUNCTION public.normalize_phone(text) SET search_path = '';
ALTER FUNCTION public.set_order_completed_at() SET search_path = '';
ALTER FUNCTION public.compute_lead_tier(integer) SET search_path = '';
ALTER FUNCTION public.compute_lead_predictions(integer, uuid, integer) SET search_path = '';
ALTER FUNCTION public.leads_before_upsert() SET search_path = '';
ALTER FUNCTION public.leads_after_upsert() SET search_path = '';
ALTER FUNCTION public.sync_product_primary_category() SET search_path = '';
ALTER FUNCTION public.inv_phase(text) SET search_path = '';
ALTER FUNCTION public.tg_order_reasons_updated_at() SET search_path = '';
ALTER FUNCTION public.order_source_actor_label(text) SET search_path = '';
ALTER FUNCTION public.order_items_total_cost(jsonb, numeric[]) SET search_path = '';
