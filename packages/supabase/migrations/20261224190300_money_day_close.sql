-- Admin app round 2, idea 6 (Ali's yes 24 Dec 2026): close the day. Staff type
-- what the Qi and Zain Cash apps say came in on a Baghdad day; the page sets it
-- beside what our receipts say and keeps who closed the day, when, and a note.
--
--   money_day_closes            one row per closed day; closing again corrects it.
--   admin_money_close(day)      ours for the day, the close, and the last days;
--                               and that day's receipts one by one, each with
--                               its photo, to hold against each app's own list.
--   admin_money_close_save(...) writes it, one staff log row each time.
--
-- Ours is counted where staff will find it in the two apps: by the day and the
-- app the receipt itself shows (what the receipt reader read off the photo,
-- 20261224190200), else by the day the shop sent it and the app it picked;
-- never by the day staff approved it. A receipt paid at 23:50, sent at 00:10
-- and approved next morning is in the first day's Qi app. What still waits,
-- and what staff refused, are told apart for each app, as they explain a
-- difference; so does money staff added by hand, which names no app. It reads
-- live, so a receipt approved after the close counts.
--
-- Service role only. Rollback: drop the two functions and the table.

CREATE TABLE public.money_day_closes (
    day date PRIMARY KEY,
    qi_iqd bigint NOT NULL CHECK (qi_iqd BETWEEN 0 AND 10000000000),
    zain_iqd bigint NOT NULL CHECK (zain_iqd BETWEEN 0 AND 10000000000),
    note text CHECK (char_length(note) BETWEEN 1 AND 500),
    closed_by uuid NOT NULL,
    closed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.money_day_closes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.money_day_closes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.money_day_closes TO service_role;
COMMENT ON TABLE public.money_day_closes IS
    'What staff read in the Qi and Zain Cash apps for a Baghdad day when they closed it. Service role only: RLS on, no policies.';

CREATE FUNCTION public.admin_money_close(_day date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
    v_day date := coalesce(_day, (now() AT TIME ZONE 'Asia/Baghdad')::date);
    v_first date;
    v_result jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_close is service-role only' USING ERRCODE = '42501';
    END IF;
    v_first := least(v_day, v_today - 6);

    WITH lines AS (
        SELECT r.id, r.tenant_id, t.business_name AS shop, r.created_at AS sent_at, r.receipt_path, false AS online,
               CASE WHEN p.paid_on BETWEEN s.day - 3 AND s.day THEN p.paid_on ELSE s.day END AS day,
               CASE WHEN p.app IN ('qi_card', 'zain_cash') THEN p.app ELSE r.method END AS method,
               CASE WHEN r.outcome IS NULL THEN 'waiting'
                    WHEN r.outcome <> 'approved' THEN 'refused'
                    WHEN f.id IS NOT NULL AND f.undone IS NULL THEN 'in'
                    ELSE 'taken_back' END AS state,
               CASE WHEN f.undone IS NULL THEN coalesce(f.amount_iqd, r.amount_iqd) ELSE r.amount_iqd END AS iqd
          FROM public.wallet_topup_requests r
          CROSS JOIN LATERAL (SELECT (r.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day) s
          JOIN public.tenants t ON t.id = r.tenant_id
          LEFT JOIN public.wallet_topup_reads p ON p.request_id = r.id
          LEFT JOIN public.wallet_transactions w
                 ON r.outcome = 'approved' AND w.type = 'topup'
                AND w.tenant_id = r.tenant_id AND w.reference_id = 'topup_request:' || r.id::text
          LEFT JOIN public.admin_money_in_facts f ON f.id = w.id
         WHERE NOT t.is_demo AND NOT coalesce(t.is_prospect, false)
           AND r.created_at >= v_first::timestamp AT TIME ZONE 'Asia/Baghdad'
        UNION ALL
        SELECT f.id, f.tenant_id, t.business_name, f.created_at, NULL, true,
               (f.created_at AT TIME ZONE 'Asia/Baghdad')::date, 'qi_card', 'in', f.amount_iqd
          FROM public.admin_money_in_facts f
          JOIN public.tenants t ON t.id = f.tenant_id
         WHERE f.source = 'qi_online' AND f.undone IS NULL
           AND f.created_at >= v_first::timestamp AT TIME ZONE 'Asia/Baghdad'
    ),
    by_hand AS (
        SELECT (f.created_at AT TIME ZONE 'Asia/Baghdad')::date AS day, sum(f.amount_iqd) AS iqd
          FROM public.admin_money_in_facts f
         WHERE f.source = 'by_hand' AND f.undone IS NULL
           AND f.created_at >= v_first::timestamp AT TIME ZONE 'Asia/Baghdad'
         GROUP BY 1
    ),
    sums AS (
        SELECT d.day, a.app,
               jsonb_build_object(
                   'in_iqd', coalesce(sum(l.iqd) FILTER (WHERE l.state = 'in'), 0),
                   'waiting_iqd', coalesce(sum(l.iqd) FILTER (WHERE l.state = 'waiting'), 0),
                   'refused_iqd', coalesce(sum(l.iqd) FILTER (WHERE l.state = 'refused'), 0)) AS ours
          FROM (SELECT v_day AS day UNION SELECT v_today - n FROM generate_series(0, 6) n) d
         CROSS JOIN (VALUES ('qi', 'qi_card'), ('zain', 'zain_cash')) a(app, method)
          LEFT JOIN lines l ON l.day = d.day AND l.method = a.method
         GROUP BY d.day, a.app
    ),
    days AS (
        SELECT m.day, jsonb_object_agg(m.app, m.ours) AS ours FROM sums m GROUP BY m.day
    )
    SELECT jsonb_build_object(
        'today', v_today,
        'days', jsonb_agg(jsonb_build_object(
            'day', d.day,
            'ours', d.ours,
            'by_hand_iqd', coalesce(h.iqd, 0),
            'close', CASE WHEN c.day IS NOT NULL THEN jsonb_build_object(
                'qi_iqd', c.qi_iqd, 'zain_iqd', c.zain_iqd, 'note', c.note, 'closed_at', c.closed_at,
                'closed_by', coalesce((SELECT coalesce(nullif(btrim(a.display_name), ''), nullif(split_part(a.email, '@', 1), ''))
                                         FROM public.admin_users a WHERE a.user_id = c.closed_by), 'Staff')) END)
            ORDER BY d.day),
        'receipts', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                            'id', l.id, 'tenant_id', l.tenant_id, 'shop', l.shop,
                            'app', CASE l.method WHEN 'qi_card' THEN 'qi' ELSE 'zain' END,
                            'state', l.state, 'iqd', l.iqd, 'sent_at', l.sent_at, 'online', l.online,
                            'receipt_path', l.receipt_path)
                            ORDER BY l.sent_at, l.id), '[]'::jsonb)
                       FROM lines l WHERE l.day = v_day))
      INTO v_result
      FROM days d
      LEFT JOIN public.money_day_closes c ON c.day = d.day
      LEFT JOIN by_hand h ON h.day = d.day;

    RETURN v_result || jsonb_build_object('day', v_day);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_money_close(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_close(date) TO service_role;

CREATE FUNCTION public.admin_money_close_save(_admin uuid, _day date, _qi bigint, _zain bigint, _note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_note text := nullif(btrim(coalesce(_note, '')), '');
    v_ours jsonb;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_money_close_save is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_admin, ARRAY['super_admin', 'support_staff']);
    IF _day IS NULL OR _day > (now() AT TIME ZONE 'Asia/Baghdad')::date THEN
        RAISE EXCEPTION 'close_day_not_yet' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.money_day_closes (day, qi_iqd, zain_iqd, note, closed_by, closed_at)
    VALUES (_day, _qi, _zain, v_note, _admin, now())
    ON CONFLICT (day) DO UPDATE
       SET qi_iqd = excluded.qi_iqd, zain_iqd = excluded.zain_iqd, note = excluded.note,
           closed_by = excluded.closed_by, closed_at = excluded.closed_at;

    SELECT d -> 'ours' INTO v_ours
      FROM jsonb_array_elements(public.admin_money_close(_day) -> 'days') d
     WHERE d ->> 'day' = _day::text;
    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, tenant_id, action, details)
    VALUES (_admin, v_email, NULL, 'money_day_closed',
            jsonb_build_object('day', _day,
                               -- Each app beside its own receipts: two differences that cancel out are no match.
                               'matches', _qi = (v_ours #>> '{qi,in_iqd}')::numeric AND _zain = (v_ours #>> '{zain,in_iqd}')::numeric,
                               'apps_iqd', _qi + _zain,
                               'ours_iqd', (v_ours #>> '{qi,in_iqd}')::numeric + (v_ours #>> '{zain,in_iqd}')::numeric,
                               'note', v_note));
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_money_close_save(uuid, date, bigint, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_money_close_save(uuid, date, bigint, bigint, text) TO service_role;
