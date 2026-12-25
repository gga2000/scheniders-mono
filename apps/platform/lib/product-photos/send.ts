import { insertWithId } from "@/lib/insert-once";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/upload-file";
import { photoQueue, type PhotoQueue, type WaitingPhoto } from "./queue";

const BUCKET = "product-images";

/** The product was deleted while its photo waited. */
export class ProductGoneError extends Error {
    constructor() {
        super("the product of this photo no longer exists");
        this.name = "ProductGoneError";
    }
}

/**
 * Put one photo on its product: the main photo when it has none, else the last
 * of the strip beside it. Every step can run twice, since the answer to the
 * first run may have been lost: the file and the strip row carry the photo's
 * own id, and a main photo that is already this one is left alone.
 */
export async function sendPhoto({ id, productId, tenantId, blob }: WaitingPhoto): Promise<void> {
    const product = await supabase.from("products").select("image_url").eq("id", productId).eq("tenant_id", tenantId).maybeSingle();
    if (product.error) throw product.error;
    if (!product.data) throw new ProductGoneError();

    const path = `gallery/${productId}/${id}.jpg`;
    const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    if (product.data.image_url === url) return;

    await uploadFile(BUCKET, path, blob, { cacheControl: "31536000", contentType: "image/jpeg" });

    const empty = product.data.image_url;
    if (!empty?.trim()) {
        // Only while it is still as read: someone at the computer may have picked one meanwhile.
        const write = supabase.from("products").update({ image_url: url }).eq("id", productId).eq("tenant_id", tenantId);
        const main = await (empty === null ? write.is("image_url", null) : write.eq("image_url", empty)).select("id");
        if (main.error) throw main.error;
        if (main.data.length > 0) return;
    }

    const last = await supabase
        .from("product_images")
        .select("display_order")
        .eq("product_id", productId)
        .order("display_order", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (last.error) throw last.error;
    await insertWithId("product_images", id, {
        product_id: productId,
        tenant_id: tenantId,
        image_url: url,
        alt_text: "",
        display_order: (last.data?.display_order ?? -1) + 1,
    }, "id");
}

export const productPhotoQueue = (): PhotoQueue => photoQueue(sendPhoto);
