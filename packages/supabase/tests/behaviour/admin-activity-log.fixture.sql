-- The staff log as live holds it, with the three indexes it had before
-- 20261224201003 and enough steps for the planner to choose: 40 days of 500.
CREATE TABLE public.admin_activity_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id uuid,
    tenant_id uuid,
    action text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_admin_activity_logs_admin ON public.admin_activity_logs (admin_user_id, created_at DESC);
CREATE INDEX idx_admin_activity_logs_tenant ON public.admin_activity_logs (tenant_id, created_at DESC);
CREATE INDEX idx_admin_activity_logs_action ON public.admin_activity_logs (action);

INSERT INTO public.admin_activity_logs (admin_user_id, tenant_id, action, details, created_at)
SELECT ('00000000-0000-4000-8000-00000000000' || (n % 4))::uuid,
       ('10000000-0000-4000-8000-0000000000' || lpad((n % 60)::text, 2, '0'))::uuid,
       CASE n % 3 WHEN 0 THEN 'support_task_logged' WHEN 1 THEN 'top_up_wallet' ELSE 'status_change' END,
       jsonb_build_object('n', n),
       timestamptz '2026-11-01 00:00:00+03' + (n / 500) * interval '1 day' + (n % 500) * interval '2 minutes'
  FROM generate_series(0, 19999) AS n;
