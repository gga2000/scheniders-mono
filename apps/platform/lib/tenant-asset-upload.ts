import { fitInside, UnreadablePhotoError } from "@/lib/product-photos/shrink";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/upload-file";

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

/** The longest side a big logo is made down to: about four times the store header's, and sharp on a printed label. */
export const LOGO_LONGEST_SIDE = 1024;
const LOGO_QUALITY = 0.9;

/**
 * A logo over LOGO_MAX_BYTES, made smaller in the browser rather than turned
 * away (audit, 25 Dec: a phone photo of the shop's sign, or a print shop's
 * file, is often bigger). No side longer than LOGO_LONGEST_SIDE, turned the
 * right way up, transparency kept (WebP; a JPEG stays a JPEG). A file within
 * the limit comes back as it is. Throws UnreadablePhotoError when the
 * browser can't open it as a picture.
 */
export async function shrinkLogo(file: File): Promise<File> {
    if (file.size <= LOGO_MAX_BYTES) return file;
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
        throw new UnreadablePhotoError();
    });
    try {
        const { width, height } = fitInside(picture, LOGO_LONGEST_SIDE);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const pen = canvas.getContext("2d");
        if (!pen) throw new UnreadablePhotoError();
        pen.drawImage(picture, 0, 0, width, height);
        const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((made) => (made ? resolve(made) : reject(new UnreadablePhotoError())), type, LOGO_QUALITY);
        });
        // A browser that can't write WebP writes PNG instead: the name says what it wrote.
        const ext = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
        const base = file.name.replace(/\.[^.]+$/, "") || "logo";
        return new File([blob], `${base}.${ext}`, { type: blob.type });
    } finally {
        picture.close();
    }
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
    const path = `${tenantId}/${name}-${crypto.randomUUID()}.${ext}`;
    await uploadFile("tenant-assets", path, file);
    return supabase.storage.from("tenant-assets").getPublicUrl(path).data.publicUrl;
}
