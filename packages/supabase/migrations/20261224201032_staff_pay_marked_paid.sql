-- Admin app round 2 (Ali, 24 Dec 2026), idea "Commissions by month, marked as
-- paid": Team > Commissions shows a super admin each person's staff pay of one
-- Baghdad month (250,000 + 1,000 for every shop paying at the month's end) and
-- marks it paid. No money moves here: it is a record of a payment made by hand.
--
-- The amount is worked out in the app (lib/paying-merchants bonusMonths, from
-- admin_paying_merchants), the one place that rule lives; the server sends it
-- here and it is kept as it was at the press.
--
--   admin_staff_pay_marks            one row per mark. One mark in force per
--                                    person and month (partial unique index);
--                                    an undone one stays as history.
--   admin_staff_pay_mark             super admin. A second mark gives back the
--                                    first, whoever presses.
--   admin_staff_pay_undo             super admin. Undoing twice is one undo.
-- Both writes add their staff log line in the same transaction.
-- Service role only; RLS on with no policy.
-- Rollback: DROP FUNCTION public.admin_staff_pay_undo(uuid, uuid),
--             public.admin_staff_pay_mark(uuid, uuid, date, bigint, integer, timestamptz);
--           DROP TABLE public.admin_staff_pay_marks;

CREATE TABLE public.admin_staff_pay_marks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- No foreign key: a payment stays on record when the login is gone, by the names kept here.
    admin_user_id uuid NOT NULL,
    person_name text NOT NULL,
    month date NOT NULL CHECK (extract(day FROM month) = 1),
    amount_iqd bigint NOT NULL CHECK (amount_iqd > 0),
    -- How many shops were paying when it was marked.
    payers integer NOT NULL CHECK (payers >= 0),
    marked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    marked_by uuid NOT NULL,
    marked_by_name text NOT NULL,
    undone_at timestamptz,
    undone_by uuid,
    CONSTRAINT admin_staff_pay_marks_undone CHECK ((undone_at IS NULL) = (undone_by IS NULL))
);
CREATE UNIQUE INDEX admin_staff_pay_marks_one_in_force
    ON public.admin_staff_pay_marks (admin_user_id, month) WHERE undone_at IS NULL;

ALTER TABLE public.admin_staff_pay_marks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_staff_pay_marks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.admin_staff_pay_marks TO service_role;
COMMENT ON TABLE public.admin_staff_pay_marks IS
    'Staff pay marked as paid, per person and Baghdad month, with the amount frozen. Admin app only: service role.';

CREATE FUNCTION public.admin_staff_pay_mark(
    _by uuid,
    _person uuid,
    _month date,
    _amount bigint,
    _payers integer,
    _now timestamptz DEFAULT now()
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_name text;
    v_by_name text;
    v_row public.admin_staff_pay_marks;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_pay_mark is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_by, ARRAY['super_admin']);

    IF _amount IS NULL OR _payers IS NULL OR _month IS NULL OR extract(day FROM _month) <> 1
       OR _month > (_now AT TIME ZONE 'Asia/Baghdad')::date THEN
        RAISE EXCEPTION 'staff_pay_month_wrong' USING ERRCODE = 'P0001';
    END IF;
    -- Staff pay is the support staff's; a login switched off since is still owed its months.
    SELECT coalesce(nullif(btrim(a.display_name), ''), 'Unnamed') INTO v_name
      FROM public.admin_users a WHERE a.user_id = _person AND a.admin_role = 'support_staff';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'staff_pay_person_wrong' USING ERRCODE = 'P0001';
    END IF;
    SELECT coalesce(nullif(btrim(a.display_name), ''), v_email, 'Unnamed') INTO v_by_name
      FROM public.admin_users a WHERE a.user_id = _by;

    -- Two people at once, or a retry: the second waits here, then finds the first's mark.
    PERFORM pg_advisory_xact_lock(hashtextextended('staff_pay:' || _person::text || ':' || _month::text, 0));
    SELECT * INTO v_row FROM public.admin_staff_pay_marks p
     WHERE p.admin_user_id = _person AND p.month = _month AND p.undone_at IS NULL;
    IF FOUND THEN
        RETURN jsonb_build_object('duplicate', true, 'id', v_row.id, 'amount_iqd', v_row.amount_iqd,
                                  'at', v_row.marked_at, 'by', v_row.marked_by_name);
    END IF;

    INSERT INTO public.admin_staff_pay_marks (admin_user_id, person_name, month, amount_iqd, payers, marked_by, marked_by_name)
    VALUES (_person, v_name, _month, _amount, _payers, _by, v_by_name)
    RETURNING * INTO v_row;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_by, v_email, 'staff_pay_marked_paid',
            jsonb_build_object('payment_id', v_row.id, 'person_id', _person, 'person', v_name,
                               'month', to_char(_month, 'YYYY-MM'), 'amount_iqd', _amount));

    RETURN jsonb_build_object('duplicate', false, 'id', v_row.id, 'amount_iqd', v_row.amount_iqd,
                              'at', v_row.marked_at, 'by', v_by_name);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_staff_pay_mark(uuid, uuid, date, bigint, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_pay_mark(uuid, uuid, date, bigint, integer, timestamptz) TO service_role;

CREATE FUNCTION public.admin_staff_pay_undo(_by uuid, _payment uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_email text;
    v_row public.admin_staff_pay_marks;
BEGIN
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'admin_staff_pay_undo is service-role only' USING ERRCODE = '42501';
    END IF;
    v_email := public.staff_actor_email(_by, ARRAY['super_admin']);

    SELECT * INTO v_row FROM public.admin_staff_pay_marks p WHERE p.id = _payment FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'staff_pay_mark_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_row.undone_at IS NOT NULL THEN
        RETURN jsonb_build_object('duplicate', true, 'id', v_row.id);
    END IF;

    UPDATE public.admin_staff_pay_marks p
       SET undone_at = clock_timestamp(), undone_by = _by
     WHERE p.id = _payment;

    INSERT INTO public.admin_activity_logs (admin_user_id, actor_email, action, details)
    VALUES (_by, v_email, 'staff_pay_paid_undone',
            jsonb_build_object('payment_id', v_row.id, 'person_id', v_row.admin_user_id, 'person', v_row.person_name,
                               'month', to_char(v_row.month, 'YYYY-MM'), 'amount_iqd', v_row.amount_iqd));

    RETURN jsonb_build_object('duplicate', false, 'id', v_row.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_staff_pay_undo(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_staff_pay_undo(uuid, uuid) TO service_role;
