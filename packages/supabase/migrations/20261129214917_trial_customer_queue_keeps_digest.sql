-- Security week (29 Nov), E-07: the trial customer queue keeps the
-- customer's digest, not the phone.
--
-- trial_customer_left (20261122212453) queued the normalized phone of a
-- customer a counted order left, until the hourly sweep read it again. Every
-- other place the one-trial check keeps a customer holds only the keyed
-- digest (trial_customer_digests); this queue held the phone itself, up to
-- an hour, for every store. Now the trigger queues the digest
-- (trial_fingerprint_digest, the same key the lists use), and the sweep finds
-- the customer's first counted order by hashing that store's counted orders
-- (deleted ones too, as trial_customer_first_order read them) instead of
-- looking the phone up. Only stores with a customer queued are read (live,
-- 29 Nov: the largest store has about 3,400 counted orders).
--
-- The phones already queued become digests here, so no phone is left; the
-- column stays (empty) and the sweep still reads one, should a row be
-- queued by the old trigger while this applies.
--
-- Each body is the newest in the migrations (checked equal to live by md5 on
-- 29 Nov) with those lines changed. Grants are stated again.

ALTER TABLE public.trial_customer_left ADD COLUMN IF NOT EXISTS digest text;

COMMENT ON TABLE public.trial_customer_left IS
    'Fermi B5: the customer (trial_fingerprint_digest, never the phone) a counted order had before it stopped counting or its phone or date changed. Filled by triggers on orders, emptied by each trial_customer_sweep, which reads those customers again.';
COMMENT ON COLUMN public.trial_customer_left.phone IS
    'Empty since 20261129190807 (the digest is queued instead); read by the sweep only for a row queued before.';

CREATE OR REPLACE FUNCTION public.trial_customer_queue_left()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _phone text;
BEGIN
    IF NOT public.trial_counts_order(OLD) THEN
        RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF public.trial_counts_order(NEW)
           AND OLD.phone IS NOT DISTINCT FROM NEW.phone
           AND OLD.tenant_id IS NOT DISTINCT FROM NEW.tenant_id
           AND OLD.created_at IS NOT DISTINCT FROM NEW.created_at THEN
            RETURN NULL;
        END IF;
    END IF;
    -- The customer's digest, never the phone (E-07). Only an Iraqi mobile
    -- is on the lists (as the sweep records them), so nothing else is queued.
    _phone := public.normalize_phone(OLD.phone);
    IF length(_phone) BETWEEN 10 AND 12 THEN
        INSERT INTO public.trial_customer_left (tenant_id, digest)
        VALUES (OLD.tenant_id, public.trial_fingerprint_digest('customer', _phone));
    END IF;
    RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trial_customer_sweep()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    _pepper text;
    _from timestamptz;
    _to timestamptz := now();
    _recorded integer;
    _redated integer;
    _removed integer;
    _checked integer := 0;
    _tenant uuid;
BEGIN
    SELECT s.decrypted_secret INTO _pepper
      FROM vault.decrypted_secrets s
     WHERE s.name = 'trial_fingerprint_pepper';
    IF _pepper IS NULL THEN
        RAISE EXCEPTION 'trial_fingerprint_pepper is missing from the vault';
    END IF;

    -- One sweep at a time. A change committed late can carry an updated_at
    -- before the last sweep, so each sweep looks an hour further back.
    SELECT swept_through - interval '1 hour' INTO _from
      FROM public.trial_customer_sweep_state
     WHERE id
       FOR UPDATE;

    -- Store by store, so each read stays on that store's (tenant_id,
    -- updated_at) index instead of reading every order.
    INSERT INTO public.trial_customer_digests AS d (digest, tenant_id, first_order_at)
    SELECT encode(extensions.hmac('customer:' || o.p, _pepper, 'sha256'), 'hex'), t.id, min(o.created_at)
      FROM public.tenants t
     CROSS JOIN LATERAL (
            SELECT x.created_at, public.normalize_phone(x.phone) AS p
              FROM public.orders x
             WHERE x.tenant_id = t.id
               AND x.updated_at >= _from
               AND public.trial_counts_order(x)
           ) o
     WHERE NOT public.trial_check_skipped(t.id)
       AND length(o.p) BETWEEN 10 AND 12
     GROUP BY 1, 2
    ON CONFLICT (digest, tenant_id) DO UPDATE
       SET first_order_at = EXCLUDED.first_order_at
     WHERE EXCLUDED.first_order_at < d.first_order_at;
    GET DIAGNOSTICS _recorded = ROW_COUNT;

    -- Customers an order left: gone when the store has no counted order for
    -- that customer any more, else dated by the first one left. This runs
    -- after the adding above, so a change committed in between is read here,
    -- and one committed later waits in the queue for the next sweep.
    -- The queue holds the customer's digest, not the phone (E-07), so each
    -- store with a customer queued has its counted orders (deleted ones too,
    -- as before) hashed again here; a row queued before that carries the
    -- phone and is hashed the same way.
    WITH taken AS (
        DELETE FROM public.trial_customer_left RETURNING tenant_id, phone, digest
    ), keys AS (
        SELECT DISTINCT k.tenant_id,
               coalesce(k.digest, encode(extensions.hmac('customer:' || k.phone, _pepper, 'sha256'), 'hex')) AS digest
          FROM taken k
         WHERE k.digest IS NOT NULL OR length(k.phone) BETWEEN 10 AND 12
    ), counted AS (
        SELECT x.tenant_id,
               encode(extensions.hmac('customer:' || public.normalize_phone(x.phone), _pepper, 'sha256'), 'hex') AS digest,
               min(x.created_at) AS first_order_at
          FROM (SELECT DISTINCT k.tenant_id FROM keys k) s
          JOIN public.orders x ON x.tenant_id = s.tenant_id
         WHERE public.trial_counts_order(x)
           AND length(public.normalize_phone(x.phone)) BETWEEN 10 AND 12
         GROUP BY 1, 2
    ), now_first AS (
        SELECT k.tenant_id, k.digest, c.first_order_at
          FROM keys k
          LEFT JOIN counted c ON c.tenant_id = k.tenant_id AND c.digest = k.digest
    ), dropped AS (
        DELETE FROM public.trial_customer_digests d
         USING now_first n
         WHERE n.first_order_at IS NULL
           AND d.tenant_id = n.tenant_id
           AND d.digest = n.digest
        RETURNING 1
    ), redated AS (
        UPDATE public.trial_customer_digests d
           SET first_order_at = n.first_order_at
          FROM now_first n
         WHERE n.first_order_at IS NOT NULL
           AND d.tenant_id = n.tenant_id
           AND d.digest = n.digest
           AND d.first_order_at IS DISTINCT FROM n.first_order_at
        RETURNING 1
    )
    SELECT (SELECT count(*) FROM dropped), (SELECT count(*) FROM redated)
      INTO _removed, _redated;

    UPDATE public.trial_customer_sweep_state SET swept_through = _to WHERE id;

    FOR _tenant IN
        SELECT t.id
          FROM public.tenants t
         WHERE t.status = 'trial'
           AND NOT public.trial_check_skipped(t.id)
           AND (SELECT count(*) FROM (SELECT 1 FROM public.orders o
                                       WHERE o.tenant_id = t.id AND public.trial_counts_order(o)
                                       LIMIT 30) n) = 30
         ORDER BY t.created_at
    LOOP
        PERFORM public.trial_check_run(_tenant);
        _checked := _checked + 1;
    END LOOP;

    RETURN jsonb_build_object('recorded', _recorded + _redated, 'removed', _removed, 'checked', _checked);
END;
$function$;

UPDATE public.trial_customer_left
   SET digest = public.trial_fingerprint_digest('customer', phone),
       phone = NULL
 WHERE digest IS NULL
   AND length(phone) BETWEEN 10 AND 12;
DELETE FROM public.trial_customer_left WHERE digest IS NULL;

REVOKE ALL ON FUNCTION public.trial_customer_queue_left() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.trial_customer_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trial_customer_sweep() TO service_role;
