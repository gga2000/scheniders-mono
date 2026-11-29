-- =============================================================================
-- Digital product files: a private bucket, opened through signed links
-- =============================================================================
--
-- The product editor sent a digital product's file to the PUBLIC
-- product-images bucket, so anyone who once got its link could download the
-- paid file forever, with no way to take the link back. (That bucket's
-- 5 MB image-only limits also refused most real files: PDFs, ZIPs, audio.)
--
-- New uploads go to `digital-files`:
--   * private: no public URL; a file opens only through a signed link that
--     runs out, or with the service role on the server;
--   * one folder per shop, `<tenant_id>/<uuid>.<ext>`, and only that shop's
--     members who may edit products can upload, read or delete there
--     (has_tenant_permission: active membership, so a support look-only
--     view gets nothing);
--   * 100 MB per file, and only the types the editor stores files under
--     (apps/platform/lib/digital-file.ts DIGITAL_FILE_TYPES, kept equal by
--     digital-file.test.ts). None of them renders as a web page.
--
-- Additive and backward compatible: product-images and its policies are not
-- touched, so the editor now on main keeps working until the new one
-- deploys. Nothing needs moving: on 29 Nov 2026 no product had a
-- download_url and no object sat under product-images/digital/. Links a
-- merchant pasted (their own hosting) stay as they are.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'digital-files', 'digital-files', false, 104857600,
    ARRAY[
        'application/pdf',
        'application/epub+zip',
        'application/zip',
        'application/vnd.rar',
        'application/x-7z-compressed',
        'audio/mpeg',
        'audio/mp4',
        'audio/wav',
        'video/mp4',
        'video/quicktime',
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ]
)
ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Whether the caller may upload, read or delete this object of the
-- digital-files bucket: `<tenant_id>/<uuid>.<ext>` exactly, in a shop where
-- the caller may edit products. The shape is checked before the cast, so a
-- malformed name is a plain false, never an error.
CREATE OR REPLACE FUNCTION public.digital_file_accessible(p_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_parts text[] := string_to_array(p_name, '/');
BEGIN
    IF auth.uid() IS NULL
       OR coalesce(array_length(v_parts, 1), 0) <> 2
       OR v_parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR v_parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$' THEN
        RETURN false;
    END IF;

    RETURN public.has_tenant_permission(v_parts[1]::uuid, 'products.edit');
END;
$function$;

REVOKE ALL ON FUNCTION public.digital_file_accessible(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.digital_file_accessible(text) TO authenticated, service_role;

-- No UPDATE policy: the editor never overwrites a file (each upload gets a
-- new name), so nobody can swap the bytes behind a product's link.
DROP POLICY IF EXISTS digital_files_insert ON storage.objects;
CREATE POLICY digital_files_insert ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'digital-files' AND public.digital_file_accessible(name));

DROP POLICY IF EXISTS digital_files_select ON storage.objects;
CREATE POLICY digital_files_select ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'digital-files' AND public.digital_file_accessible(name));

DROP POLICY IF EXISTS digital_files_delete ON storage.objects;
CREATE POLICY digital_files_delete ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'digital-files' AND public.digital_file_accessible(name));
