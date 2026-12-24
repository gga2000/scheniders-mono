-- One trial per merchant: a stranger cannot end another shop's trial (security
-- audit, 24 Dec 2026, S-3). The check compared phones and emails anyone can
-- type into their own old, unpaid store, at any time, so typing a new shop's
-- phone and email there ended that shop's trial. A match still ends the trial
-- when the earlier store really held it (auth_mailbox_proven, 24 Dec); any
-- other one goes to the staff list and keeps the trial.

CREATE OR REPLACE FUNCTION public.trial_check_run(_tenant_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _status text;
    _created timestamptz;
    _signals jsonb;
    _strong integer;
    _medium integer;
    _trusted integer;
    _overlap jsonb;
    _overlap_stores integer;
    _verdict text;
    _decision text;
BEGIN
    -- Only ever called from inside the database (a trigger or the hourly
    -- sweep, which run as the owner). Called straight through the API it runs
    -- as the API role, and is refused.
    IF current_user IN ('anon', 'authenticated', 'service_role') THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    SELECT t.status::text, t.created_at INTO _status, _created
      FROM public.tenants t WHERE t.id = _tenant_id;
    IF NOT FOUND OR public.trial_check_skipped(_tenant_id) THEN
        RETURN NULL;
    END IF;

    -- Every store's identifiers are kept, paying or not: a paying store that
    -- stops paying counts as an earlier store from then on.
    PERFORM public.trial_fingerprints_refresh(_tenant_id);

    IF _status <> 'trial' THEN
        RETURN NULL;
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object('family', h.family, 'source', h.source, 'tenant_id', h.matched)
                              ORDER BY h.family, h.source, h.matched), '[]'::jsonb),
           count(DISTINCT h.digest) FILTER (WHERE h.family = 'prime'),
           count(DISTINCT h.family || ':' || h.digest) FILTER (WHERE h.family IN ('phone', 'email')),
           count(DISTINCT h.family || ':' || h.digest) FILTER (WHERE h.family IN ('phone', 'email') AND h.trusted)
      INTO _signals, _strong, _medium, _trusted
      FROM (
            SELECT DISTINCT m.family, m.digest, m.source, f.tenant_id AS matched,
                   -- Anyone can type a stranger's phone or email into their own
                   -- old store, to end that stranger's trial. So a match ends a
                   -- trial only when the earlier store had the phone before this
                   -- one existed, or signs in with the email and its owner has
                   -- proven the mailbox. Any other match is for staff to look at.
                   CASE m.family
                       WHEN 'phone' THEN f.first_seen_at < _created
                       WHEN 'email' THEN EXISTS (
                           SELECT 1
                             FROM public.tenant_members tm
                             JOIN auth.users u ON u.id = tm.user_id
                            WHERE tm.tenant_id = f.tenant_id
                              AND public.trial_fingerprint_digest('email', public.trial_email_key(u.email)) = f.digest
                              AND public.auth_mailbox_proven(u.id))
                       ELSE true
                   END AS trusted
              FROM public.trial_fingerprints m
              JOIN public.trial_fingerprints f
                ON f.family = m.family AND f.digest = m.digest AND f.tenant_id <> m.tenant_id
              JOIN public.tenants o ON o.id = f.tenant_id
             WHERE m.tenant_id = _tenant_id
               AND o.created_at < _created
               AND NOT public.trial_check_skipped(o.id)
               AND NOT public.tenant_is_paying(o.id)
           ) h;

    -- Customers shared with an earlier store (from 30 delivered orders on):
    -- one medium sign, however many earlier stores share them. Staff see how
    -- many of how many; never which customers.
    SELECT coalesce(jsonb_agg(jsonb_build_object('family', 'customers', 'source', 'customer_overlap',
                                                 'tenant_id', x.tenant_id, 'matched', x.matched,
                                                 'customers', x.customers)
                              ORDER BY x.tenant_id), '[]'::jsonb),
           count(*)
      INTO _overlap, _overlap_stores
      FROM public.trial_customer_overlap(_tenant_id) x
      JOIN public.tenants o ON o.id = x.tenant_id
     WHERE o.created_at < _created
       AND NOT public.trial_check_skipped(o.id)
       AND NOT public.tenant_is_paying(o.id);
    _signals := _signals || _overlap;
    IF _overlap_stores > 0 THEN
        _medium := _medium + 1;
        _trusted := _trusted + 1;
    END IF;

    _verdict := CASE
        WHEN _strong > 0 OR _trusted >= 2 THEN 'no_trial'
        WHEN _medium >= 1 THEN 'review'
    END;
    IF _verdict IS NULL THEN
        RETURN NULL;
    END IF;

    -- A verdict never goes back down (an earlier store that starts paying
    -- leaves the list of signals, not the decision already taken).
    INSERT INTO public.trial_checks AS c (tenant_id, verdict, signals)
    VALUES (_tenant_id, _verdict, _signals)
    ON CONFLICT (tenant_id) DO UPDATE
       SET verdict = CASE WHEN c.verdict = 'no_trial' THEN 'no_trial' ELSE EXCLUDED.verdict END,
           signals = EXCLUDED.signals,
           updated_at = now()
     WHERE c.signals IS DISTINCT FROM EXCLUDED.signals
        OR (c.verdict = 'review' AND EXCLUDED.verdict = 'no_trial');

    SELECT c.verdict, c.staff_decision INTO _verdict, _decision
      FROM public.trial_checks c WHERE c.tenant_id = _tenant_id;

    IF _verdict = 'no_trial'
       AND _decision IS DISTINCT FROM 'allow_trial'
       AND public.trial_check_end_trial(_tenant_id) THEN
        UPDATE public.trial_checks SET trial_withheld_at = now() WHERE tenant_id = _tenant_id;
        INSERT INTO public.admin_activity_logs (admin_label, tenant_id, action, details)
        VALUES ('system', _tenant_id, 'trial_withheld',
                jsonb_build_object('signals', (SELECT jsonb_agg(DISTINCT s->>'family') FROM jsonb_array_elements(_signals) s)));
    END IF;

    RETURN _verdict;
END;
$function$;
