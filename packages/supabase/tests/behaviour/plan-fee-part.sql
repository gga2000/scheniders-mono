-- Shared fixture part (\ir from a suite's fixture): the price history that
-- plan_order_fee() reads since 20261216060100_plan_control. Empty here, so a
-- shop pays the plan_limits fee, as before that migration; the plan-control
-- suite fills it to test fees that change at the next renewal.
CREATE TABLE public.plan_price_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan public.plan_tier NOT NULL,
    base_price_iqd integer NOT NULL,
    order_price_iqd integer NOT NULL,
    valid_from timestamptz NOT NULL,
    change_id bigint,
    created_at timestamptz NOT NULL DEFAULT now()
);
