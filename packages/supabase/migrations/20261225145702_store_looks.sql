-- Changing a shop's look, with the old one kept whole to go back to.
--
-- An open shop can change its look on /store/looks. Products, prices, orders
-- and customers are no part of a look; the pages, colours, header and footer
-- are (tenants.store_config_v2). change_store_look() writes them, and keeps
-- the live store and the draft as they were in the same transaction: no shop
-- changes its look without its way back.
--
-- store_looks, one row per shop:
--   tried_*     the shop in a look its merchant is trying on. Only their own
--               browser shows it (the store's draft view), never a shopper's.
--   previous_*  what the shop wore before the last change: the live store and
--               the draft, whole.
-- The merchant app's server reads and writes it, after checking who asks.
--
-- Rollback: drop the function, then the table.

SET LOCAL lock_timeout = '3s';

CREATE TABLE public.store_looks (
    tenant_id      uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    tried_look     text,
    tried_config   jsonb,
    tried_at       timestamptz,
    previous_live  jsonb,
    previous_draft jsonb,
    changed_at     timestamptz
);

ALTER TABLE public.store_looks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_looks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.store_looks TO service_role;

-- p_live   the live store in the look, or null to leave the live store as it is
-- p_draft  the draft in the look, or null for no draft
-- p_keep_earlier  the shop only waits in a look it never wore (a draft): what
--   it had before that one stays the one to go back to
CREATE FUNCTION public.change_store_look(
    p_tenant_id uuid,
    p_live jsonb,
    p_draft jsonb,
    p_expected_sync_rev bigint,
    p_old_label text DEFAULT NULL,
    p_keep_earlier boolean DEFAULT false
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_live      jsonb;
    v_draft     jsonb;
    v_rev       bigint;
    v_published public.store_config_versions;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF p_tenant_id IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
        RAISE EXCEPTION 'forbidden: changing the look requires an admin role' USING ERRCODE = '42501';
    END IF;
    -- p_live is checked by the publish below. The draft takes the same bar as
    -- save_store_config_v2_draft: a draft that could never go live is refused.
    IF p_draft IS NOT NULL THEN
        IF jsonb_typeof(p_draft) IS DISTINCT FROM 'object' OR (p_draft->>'schema_version') IS DISTINCT FROM '2' THEN
            RAISE EXCEPTION 'invalid store_config_v2 draft (a json object with schema_version 2)' USING ERRCODE = '22023';
        END IF;
        IF pg_column_size(p_draft) > 2097152 THEN
            RAISE EXCEPTION 'store_config_v2 too large' USING ERRCODE = '22023';
        END IF;
    END IF;

    -- The lock every writer of the store takes (publish, draft saves, identity).
    PERFORM pg_advisory_xact_lock(hashtext('store_config_' || p_tenant_id::text));

    SELECT store_config_v2, store_config_v2_draft, store_config_sync_rev
      INTO v_live, v_draft, v_rev
      FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'shop not found' USING ERRCODE = 'P0002';
    END IF;
    -- The new look was made from a copy that is behind: nothing is written.
    IF v_rev IS DISTINCT FROM p_expected_sync_rev THEN
        RAISE EXCEPTION 'draft_changed' USING ERRCODE = 'PT409';
    END IF;

    INSERT INTO public.store_looks AS kept (tenant_id, previous_live, previous_draft, changed_at)
    VALUES (p_tenant_id, v_live, v_draft, now())
    ON CONFLICT (tenant_id) DO UPDATE
       SET previous_live  = CASE WHEN p_keep_earlier AND kept.changed_at IS NOT NULL THEN kept.previous_live ELSE excluded.previous_live END,
           previous_draft = CASE WHEN p_keep_earlier AND kept.changed_at IS NOT NULL THEN kept.previous_draft ELSE excluded.previous_draft END,
           changed_at     = excluded.changed_at,
           tried_look     = NULL,
           tried_config   = NULL,
           tried_at       = NULL;

    IF p_live IS NOT NULL THEN
        -- Clears the draft and writes the new store's own version row.
        v_published := public.publish_store_config_v2(p_tenant_id, p_live);
        -- The old look by name in the version history, just under the new one.
        IF v_live IS NOT NULL THEN
            INSERT INTO public.store_config_versions (tenant_id, label, is_named, config, created_by, author_name, created_at)
            VALUES (p_tenant_id, nullif(left(btrim(p_old_label), 120), ''), true, v_live,
                    auth.uid(), v_published.author_name, v_published.created_at - interval '1 second');
        END IF;
    END IF;

    UPDATE public.tenants
       SET store_config_v2_draft = p_draft,
           updated_at = now()
     WHERE id = p_tenant_id
    RETURNING store_config_sync_rev INTO v_rev;
    RETURN v_rev;
END;
$function$;

REVOKE ALL ON FUNCTION public.change_store_look(uuid, jsonb, jsonb, bigint, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_store_look(uuid, jsonb, jsonb, bigint, text, boolean) TO authenticated;
