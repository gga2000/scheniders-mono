-- «وقف» on any day. The win-back message promises that a customer who writes
-- «وقف» gets no more, but the reply can come days later, when they are no
-- longer on the day's list. The desk can now find anyone it messaged, stop
-- them, and take a stop back; the group message window leaves them out too.
-- Three new functions over win_back_messages; nothing existing changes.

-- Everyone messaged from the desk, latest first, and everyone stopped. The
-- search reads a name or part of a number; 50 of each at most.
CREATE FUNCTION public.win_back_contacts(p_search text DEFAULT '')
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
    v_name text := coalesce(public.search_fold_arabic(btrim(p_search)), '');
    -- 0770…, 964770… and +964 770… all find 770….
    v_digits text := regexp_replace(
        regexp_replace(translate(coalesce(p_search, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), '^(00)?(964)?0?', '');
    v_result jsonb;
BEGIN
    PERFORM public.win_back_allowed(v_tenant);
    WITH people AS (
        SELECT w.customer_phone AS phone,
               max(w.created_at) FILTER (WHERE w.action = 'opened') AS messaged_at,
               max(w.created_at) FILTER (WHERE w.action = 'stop') AS stopped_at
          FROM public.win_back_messages w
         WHERE w.tenant_id = v_tenant AND w.action IN ('opened', 'stop')
         GROUP BY w.customer_phone
    ), found AS (
        SELECT p.*, m.latest_name AS name
          FROM people p
          LEFT JOIN public.mv_customer_metrics m ON m.tenant_id = v_tenant AND m.customer_phone = p.phone
         WHERE v_name = ''
            OR position(v_name IN public.search_fold_arabic(coalesce(m.latest_name, ''))) > 0
            OR (v_digits <> '' AND position(v_digits IN p.phone) > 0)
    )
    SELECT jsonb_build_object(
        'messaged', coalesce((SELECT jsonb_agg(jsonb_build_object('phone', x.phone, 'name', x.name, 'at', x.messaged_at) ORDER BY x.messaged_at DESC, x.phone)
                                FROM (SELECT * FROM found WHERE stopped_at IS NULL ORDER BY messaged_at DESC, phone LIMIT 50) x), '[]'::jsonb),
        'stopped', coalesce((SELECT jsonb_agg(jsonb_build_object('phone', x.phone, 'name', x.name, 'at', x.stopped_at) ORDER BY x.stopped_at DESC, x.phone)
                               FROM (SELECT * FROM found WHERE stopped_at IS NOT NULL ORDER BY stopped_at DESC, phone LIMIT 50) x), '[]'::jsonb),
        'stopped_total', (SELECT count(*) FROM people WHERE stopped_at IS NOT NULL))
      INTO v_result;
    RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_contacts(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_contacts(text) TO authenticated;

-- Takes a stop back, whatever day it was made. The messages stay: the 30 days still count.
CREATE FUNCTION public.win_back_allow_again(p_phone text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
BEGIN
    PERFORM public.win_back_allowed(v_tenant);
    DELETE FROM public.win_back_messages
     WHERE tenant_id = v_tenant AND customer_phone = public.normalize_phone_for_search(p_phone) AND action = 'stop';
    RETURN FOUND;
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_allow_again(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_allow_again(text) TO authenticated;

-- Which of these numbers asked for no more messages, as the caller wrote them.
-- For the group message window, which any member may open: it answers only
-- about numbers the member already holds, on every plan and permission, so
-- a stop is never missed.
CREATE FUNCTION public.win_back_stopped(p_phones text[])
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_tenant uuid := public.require_current_tenant();
BEGIN
    RETURN ARRAY(
        SELECT p.phone FROM unnest(p_phones) AS p(phone)
         WHERE public.normalize_phone_for_search(p.phone) IN (
                SELECT w.customer_phone FROM public.win_back_messages w
                 WHERE w.tenant_id = v_tenant AND w.action = 'stop'));
END;
$function$;
REVOKE ALL ON FUNCTION public.win_back_stopped(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.win_back_stopped(text[]) TO authenticated;
