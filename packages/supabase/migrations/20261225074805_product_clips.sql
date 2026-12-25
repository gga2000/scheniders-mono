-- =============================================================================
-- Product clips: a few seconds of video that play inside the product's photo
-- =============================================================================
-- Ali, 24 Dec 2026 ("watch and shop", look C): small clips play inside the
-- product cards and on the product page, one at a time.
--
-- products.clip: { path, seconds, sound } or NULL (no clip, the default).
--   path    = `<tenant_id>/<uuid>.mp4` in the product-clips bucket. The CHECK
--             ties the folder to the product's own shop, so a store can only
--             ever play its own files, and only ones that passed the bucket's
--             size limit (a merchant cannot point a card at a heavy film).
--   seconds = how long it plays, shown on the card.
--   sound   = whether the file has a sound track (the page then offers it).
--
-- product-clips bucket: public like product-images (shoppers have no session),
--   mp4 only, 3 MB per file. The editor shrinks a video to about 1 MB before it
--   sends it. Writing follows digital-files: same path shape, same rule (an
--   active member who may edit products), so the same helper decides it.
--
-- Additive: nothing on main reads the column. Run this BEFORE the storefront
-- deploys: its product reads name every column, and a missing one fails them.
-- =============================================================================

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS clip jsonb;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_clip_chk;
ALTER TABLE public.products ADD CONSTRAINT products_clip_chk CHECK (
  clip IS NULL OR coalesce(
    jsonb_typeof(clip) = 'object'
    AND clip ->> 'path' ~ ('^' || tenant_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$')
    AND jsonb_typeof(clip -> 'seconds') = 'number'
    AND (clip -> 'seconds')::numeric BETWEEN 1 AND 10
    AND jsonb_typeof(clip -> 'sound') = 'boolean'
    AND pg_column_size(clip) <= 512,
    false)
);

COMMENT ON COLUMN public.products.clip IS
  'Short product clip: {path: "<tenant_id>/<uuid>.mp4" in product-clips, seconds, sound}. NULL = none. Public catalog data.';

GRANT SELECT (clip) ON public.products TO anon, authenticated;
GRANT INSERT (clip), UPDATE (clip) ON public.products TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-clips', 'product-clips', true, 3145728, ARRAY['video/mp4'])
ON CONFLICT (id) DO UPDATE
    SET public = true,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

-- No UPDATE policy: every upload gets a new name, so nobody can swap the bytes
-- behind a card. SELECT is the shop's own files only (no listing by strangers).
DROP POLICY IF EXISTS product_clips_insert ON storage.objects;
CREATE POLICY product_clips_insert ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'product-clips' AND public.digital_file_accessible(name));

DROP POLICY IF EXISTS product_clips_select ON storage.objects;
CREATE POLICY product_clips_select ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'product-clips' AND public.digital_file_accessible(name));

DROP POLICY IF EXISTS product_clips_delete ON storage.objects;
CREATE POLICY product_clips_delete ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'product-clips' AND public.digital_file_accessible(name));

NOTIFY pgrst, 'reload schema';
