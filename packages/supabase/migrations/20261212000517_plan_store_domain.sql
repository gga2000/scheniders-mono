-- Plans phase 2, round 3 (Ali "go", 2026-12-11): a store's own domain opens on
-- Team (plan_features 'store.domain'). The merchant app adds a domain with a
-- direct insert into tenant_domains, so the claim trigger checks the plan:
-- adding one is refused below Team. A domain already added stays, keeps
-- verifying and can be removed on every plan (freeze, never take away).

CREATE OR REPLACE FUNCTION public.tenant_domains_claim_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.tenant_has_feature(NEW.tenant_id, 'store.domain') THEN
    RAISE EXCEPTION 'plan_locked_domain' USING ERRCODE = 'P0001',
      HINT = 'Your own domain opens on the Team plan.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('tenant_domains:' || NEW.tenant_id::text, 0));
  IF (SELECT count(*) FROM public.tenant_domains
      WHERE tenant_id = NEW.tenant_id AND NOT verified) >= 5 THEN
    RAISE EXCEPTION 'domain_claim_limit' USING ERRCODE = 'P0001',
      HINT = 'Remove an unverified domain first.';
  END IF;
  RETURN NEW;
END;
$function$;
