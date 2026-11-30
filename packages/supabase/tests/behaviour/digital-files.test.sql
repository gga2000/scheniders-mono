-- =============================================================================
-- digital-files: behaviour test
-- =============================================================================
--
-- WHAT THIS PROVES (after 20261129215259_digital_files_private_bucket)
--   Bucket:
--     * digital-files is private, 100 MB per file, and takes no type that
--       renders as a web page (no HTML, no SVG).
--   Who may use a shop's folder (<tenant_id>/<uuid>.<ext>):
--     * a member who may edit products uploads, reads and deletes there;
--     * an employee whose products.edit was taken away, a member of another
--       shop, an invited or disabled member, a support look-only viewer and
--       a signed-out caller get nothing;
--     * nobody overwrites a file (no update policy);
--     * a name outside the shape (no folder, a deeper path, a folder that is
--       not a shop id, a guessable name) is refused, and never errors;
--     * other buckets are not opened by these policies;
--     * anon cannot run the check; the service role is not bound by it.
--
-- RESULT: one row, 'ALL ASSERTIONS PASSED', or an error that lists every
-- failed check.
-- =============================================================================

BEGIN;

SELECT set_config('tt.failures', '', true);

CREATE OR REPLACE FUNCTION pg_temp.check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF _ok IS NOT TRUE THEN
        PERFORM set_config('tt.failures', current_setting('tt.failures') || _name || '; ', true);
    END IF;
END $$;

-- Runs _sql as the API role; true when row security refused it.
CREATE OR REPLACE FUNCTION pg_temp.refused(_sql text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE _sql;
    RETURN false;
EXCEPTION WHEN insufficient_privilege THEN
    RETURN true;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.as_user(_uid text) RETURNS void LANGUAGE sql AS $$
    SELECT set_config('test.uid', _uid, true);
$$;

-- Shop A and shop B; A's owner, an employee, one whose products.edit is
-- taken away, an invited one and a disabled one; B's owner; a staff viewer.
INSERT INTO public.user_profiles (id, is_active) VALUES
    ('20000000-0000-4000-8000-00000000000a', true),
    ('20000000-0000-4000-8000-00000000000e', true),
    ('20000000-0000-4000-8000-00000000000f', true),
    ('20000000-0000-4000-8000-000000000001', true),
    ('20000000-0000-4000-8000-000000000d15', false),
    ('20000000-0000-4000-8000-00000000000b', true),
    ('30000000-0000-4000-8000-000000000001', true);
INSERT INTO public.tenant_members (tenant_id, user_id, role, status) VALUES
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', 'admin', 'active'),
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000e', 'employee', 'active'),
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000f', 'employee', 'active'),
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'employee', 'invited'),
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000d15', 'admin', 'active'),
    ('10000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-00000000000b', 'admin', 'active');
INSERT INTO public.role_permissions (role, permission) VALUES ('employee', 'products.edit');
INSERT INTO public.user_permissions (tenant_id, user_id, permission, is_granted) VALUES
    ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000f', 'products.edit', false);
INSERT INTO public.support_view_sessions (viewer_user_id, tenant_id, expires_at) VALUES
    ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-00000000000a', now() + interval '20 minutes');
-- The look's own sign-in, so the viewer's token really has the look.
INSERT INTO auth.sessions (id, user_id) VALUES
    ('5e550000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001');

-- One file already in each shop's folder, and one image elsewhere.
INSERT INTO storage.objects (bucket_id, name) VALUES
    ('digital-files', '10000000-0000-4000-8000-00000000000a/a1111111-1111-4111-8111-111111111111.pdf'),
    ('digital-files', '10000000-0000-4000-8000-00000000000b/b1111111-1111-4111-8111-111111111111.pdf'),
    ('product-images', 'products/x.png');

DO $t$
DECLARE
    v_bucket storage.buckets%ROWTYPE;
    a_file constant text := '10000000-0000-4000-8000-00000000000a/a2222222-2222-4222-8222-222222222222.zip';
    b_file constant text := '10000000-0000-4000-8000-00000000000b/b2222222-2222-4222-8222-222222222222.zip';
    v_seen int;
BEGIN
    -- Bucket.
    SELECT * INTO v_bucket FROM storage.buckets WHERE id = 'digital-files';
    PERFORM pg_temp.check('bucket: exists', v_bucket.id IS NOT NULL);
    PERFORM pg_temp.check('bucket: private', v_bucket.public = false);
    PERFORM pg_temp.check('bucket: 100 MB', v_bucket.file_size_limit = 104857600);
    PERFORM pg_temp.check('bucket: no page types',
        NOT EXISTS (SELECT 1 FROM unnest(v_bucket.allowed_mime_types) t
                     WHERE t ILIKE '%html%' OR t ILIKE '%svg%' OR t ~* '[/+]xml$' OR t ILIKE '%javascript%' OR t ILIKE 'text/%'));
    PERFORM pg_temp.check('bucket: takes pdf and zip', v_bucket.allowed_mime_types @> ARRAY['application/pdf', 'application/zip']);

    SET LOCAL ROLE authenticated;

    -- The shop's owner.
    PERFORM pg_temp.as_user('20000000-0000-4000-8000-00000000000a');
    PERFORM pg_temp.check('owner: uploads', NOT pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, a_file)));
    SELECT count(*) INTO v_seen FROM storage.objects WHERE bucket_id = 'digital-files';
    PERFORM pg_temp.check('owner: reads only own shop files', v_seen = 2);
    PERFORM pg_temp.check('owner: no upload into another shop', pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, b_file)));
    UPDATE storage.objects SET name = name || '.x' WHERE bucket_id = 'digital-files';
    GET DIAGNOSTICS v_seen = ROW_COUNT;
    PERFORM pg_temp.check('owner: overwrites nothing', v_seen = 0);
    DELETE FROM storage.objects WHERE bucket_id = 'digital-files' AND name = a_file;
    GET DIAGNOSTICS v_seen = ROW_COUNT;
    PERFORM pg_temp.check('owner: deletes own file', v_seen = 1);
    DELETE FROM storage.objects WHERE bucket_id = 'digital-files' AND name LIKE '10000000-0000-4000-8000-00000000000b/%';
    GET DIAGNOSTICS v_seen = ROW_COUNT;
    PERFORM pg_temp.check('owner: deletes nothing of another shop', v_seen = 0);

    -- Names outside the shape.
    PERFORM pg_temp.check('shape: no folder', pg_temp.refused($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', 'a2222222-2222-4222-8222-222222222222.pdf')$q$));
    PERFORM pg_temp.check('shape: deeper path', pg_temp.refused($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', '10000000-0000-4000-8000-00000000000a/x/a2222222-2222-4222-8222-222222222222.pdf')$q$));
    PERFORM pg_temp.check('shape: folder not a shop id', pg_temp.refused($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', 'digital/a2222222-2222-4222-8222-222222222222.pdf')$q$));
    PERFORM pg_temp.check('shape: guessable name', pg_temp.refused($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', '10000000-0000-4000-8000-00000000000a/book.pdf')$q$));
    PERFORM pg_temp.check('shape: no extension', pg_temp.refused($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', '10000000-0000-4000-8000-00000000000a/a2222222-2222-4222-8222-222222222222')$q$));
    PERFORM pg_temp.check('shape: check never errors', public.digital_file_accessible('not-a-uuid/../../x') = false AND public.digital_file_accessible('') = false);

    -- An employee who may edit products.
    PERFORM pg_temp.as_user('20000000-0000-4000-8000-00000000000e');
    PERFORM pg_temp.check('employee: uploads', NOT pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, a_file)));
    SELECT count(*) INTO v_seen FROM storage.objects WHERE bucket_id = 'digital-files';
    PERFORM pg_temp.check('employee: reads own shop files', v_seen = 2);

    -- Everyone else sees and writes nothing in shop A's folder.
    PERFORM pg_temp.as_user('20000000-0000-4000-8000-00000000000f');
    PERFORM pg_temp.check('edit taken away: no upload', pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, a_file || 'f')));
    PERFORM pg_temp.check('edit taken away: reads nothing', NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'digital-files'));

    PERFORM pg_temp.as_user('20000000-0000-4000-8000-000000000001');
    PERFORM pg_temp.check('invited: reads nothing', NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'digital-files'));

    PERFORM pg_temp.as_user('20000000-0000-4000-8000-000000000d15');
    PERFORM pg_temp.check('disabled: reads nothing', NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'digital-files'));

    PERFORM pg_temp.as_user('30000000-0000-4000-8000-000000000001');
    PERFORM set_config('test.jwt', '{"session_id":"5e550000-0000-4000-8000-000000000001"}', true);
    PERFORM pg_temp.check('support viewer: the look is real', public.support_view_tenant() = '10000000-0000-4000-8000-00000000000a');
    PERFORM pg_temp.check('support viewer: no upload', pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, a_file || 's')));
    PERFORM pg_temp.check('support viewer: reads nothing', NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'digital-files'));
    PERFORM set_config('test.jwt', '', true);

    PERFORM pg_temp.as_user('20000000-0000-4000-8000-00000000000b');
    SELECT count(*) INTO v_seen FROM storage.objects WHERE bucket_id = 'digital-files' AND name LIKE '10000000-0000-4000-8000-00000000000a/%';
    PERFORM pg_temp.check('other shop: reads nothing of shop A', v_seen = 0);
    PERFORM pg_temp.check('other shop: no upload into shop A', pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, a_file || 'b')));

    PERFORM pg_temp.as_user('');
    PERFORM pg_temp.check('signed out: reads nothing', NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'digital-files'));
    PERFORM pg_temp.check('signed out: no upload', pg_temp.refused(format($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('digital-files', %L)$q$, a_file || 'o')));

    -- Other buckets are not opened by these policies.
    PERFORM pg_temp.as_user('20000000-0000-4000-8000-00000000000a');
    PERFORM pg_temp.check('other bucket: still closed', NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'product-images'));

    RESET ROLE;

    PERFORM pg_temp.check('grants: anon cannot run the check', NOT has_function_privilege('anon', 'public.digital_file_accessible(text)', 'EXECUTE'));
    PERFORM pg_temp.check('grants: authenticated runs the check', has_function_privilege('authenticated', 'public.digital_file_accessible(text)', 'EXECUTE'));

    SET LOCAL ROLE service_role;
    SELECT count(*) INTO v_seen FROM storage.objects WHERE bucket_id = 'digital-files';
    PERFORM pg_temp.check('service role: reads every shop file', v_seen = 3);
    RESET ROLE;
END
$t$;

DO $done$
BEGIN
    IF current_setting('tt.failures') <> '' THEN
        RAISE EXCEPTION 'FAILED: %', current_setting('tt.failures');
    END IF;
END
$done$;

SELECT 'ALL ASSERTIONS PASSED' AS result;

ROLLBACK;
