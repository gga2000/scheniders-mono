-- Merchants saved views, shared by the team (staff console, phase 2 item 1).
--
--   admin_saved_views   a named set of Merchants filters a staff member saved
--                       from the bookmark menu. Kept in the database, not the
--                       browser, so every staff computer shows the same list.
--                       shared: everyone sees it under TEAM; else only its
--                       maker sees it under ONLY ME. Only its maker, or a
--                       super admin, deletes it (checked by the API route).
--                       request_id: the browser's id for one save, so a save
--                       pressed again after a lost answer keeps one row.
--
-- Staff data, not shop data: no tenant_id. Server-only table: RLS on, no
-- policies, service role only (the console reads it through its API).

CREATE TABLE public.admin_saved_views (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by uuid NOT NULL,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
    filters jsonb NOT NULL CHECK (jsonb_typeof(filters) = 'object'),
    shared boolean NOT NULL DEFAULT false,
    request_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT admin_saved_views_request_id_key UNIQUE (request_id)
);

CREATE INDEX admin_saved_views_created_by ON public.admin_saved_views (created_by);

COMMENT ON TABLE public.admin_saved_views IS
    'Merchants saved views of the staff console, shared with the team or kept for their maker. Server-only: RLS on, no policies.';

ALTER TABLE public.admin_saved_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_saved_views FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.admin_saved_views TO service_role;