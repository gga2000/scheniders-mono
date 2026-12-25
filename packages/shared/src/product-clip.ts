/**
 * A product's short clip (products.clip): a few seconds of video that play
 * inside the product's photo, in the cards and on the product page. The file
 * is `<tenant_id>/<uuid>.mp4` in the public product-clips bucket; the database
 * ties the folder to the product's own shop (20261225074805_product_clips.sql).
 */

import { z } from "zod";

export const PRODUCT_CLIPS_BUCKET = "product-clips";

/** The longest clip the editor makes. */
export const CLIP_MAX_SECONDS = 8;

/** The bucket's file_size_limit. */
export const CLIP_MAX_BYTES = 3 * 1024 * 1024;

const productClipSchema = z.object({
    path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.mp4$/),
    seconds: z.number().min(1).max(10),
    /** The file has a sound track. Clips always start silent. */
    sound: z.boolean(),
});

/** products.clip as stored. */
export type ProductClip = z.infer<typeof productClipSchema>;

/** The clip as the store shows it. */
export interface ShownClip {
    url: string;
    seconds: number;
    sound: boolean;
}

/** products.clip read defensively: anything that is not a clip is no clip. */
export function parseProductClip(value: unknown): ProductClip | null {
    const parsed = productClipSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
}

export function productClipUrl(supabaseUrl: string, path: string): string {
    return new URL(`/storage/v1/object/public/${PRODUCT_CLIPS_BUCKET}/${path}`, supabaseUrl).toString();
}
