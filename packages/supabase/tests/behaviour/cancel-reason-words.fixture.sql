-- Fixture for cancel-reason-words: the shield schema and the order_reasons
-- columns the Iraqi-words migration reads and writes, shaped like live.
CREATE SCHEMA shield;

CREATE TABLE public.order_reasons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('cancel', 'reject', 'refund')),
    label_ar text NOT NULL,
    aliases text[] DEFAULT '{}'::text[]
);

-- Shop A: every untouched default cancel label, one already aliased.
INSERT INTO public.order_reasons (tenant_id, kind, label_ar, aliases) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'ألغى العميل', '{}'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'لم يرد العميل', '{"لم يرد"}'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'منتج غير متوفر', NULL),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'معلومات خاطئة', '{}'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'سعر غير مناسب', '{}'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'سبب آخر', '{}'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'طلب مكرر', '{}'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'cancel', 'زبون مشبوه', '{}'),
    -- Reject reasons keep their words in this change.
    ('aaaaaaaa-0000-4000-8000-000000000001', 'reject', 'سبب آخر', '{}');

-- Shop B already typed the new word itself: its old row stays, no duplicate.
INSERT INTO public.order_reasons (tenant_id, kind, label_ar, aliases) VALUES
    ('bbbbbbbb-0000-4000-8000-000000000002', 'cancel', 'ألغى العميل', '{}'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'cancel', 'الزبون لغى', '{}');
