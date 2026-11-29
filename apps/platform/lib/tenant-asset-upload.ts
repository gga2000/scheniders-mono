import { supabase } from "@/lib/supabase";

/** Pictures a shop's logo can be: what the storefront and the label printer both show. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export type LogoProblem = "type" | "size";

/** Why a file can't be a logo, or null when it can. */
export function logoProblem(file: Pick<File, "type" | "size">): LogoProblem | null {
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return "type";
    if (file.size > LOGO_MAX_BYTES) return "size";
    return null;
}

/**
 * Uploads a picture to the shop's own folder in `tenant-assets` and returns
 * its public address. The folder is the tenant id, which the bucket's
 * policies check against the uploader's membership. The timestamp keeps
 * every upload a fresh insert: the bucket allows inserts only, so writing
 * over an existing name fails.
 */
export async function uploadTenantAsset(tenantId: string, file: File, name: string): Promise<string> {
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${tenantId}/${name}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("tenant-assets").upload(path, file, { upsert: true });
    if (error) throw error;
    return supabase.storage.from("tenant-assets").getPublicUrl(path).data.publicUrl;
}
