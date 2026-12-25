import { supabase } from "@/lib/supabase";
import { ProductWriteDeniedError } from "@/lib/repositories/product-repository";

/**
 * Save a scanned code as the product's barcode, only while it has none: a code
 * someone typed at the computer is never replaced from the shelf.
 */
export async function keepCode(productId: string, code: string): Promise<void> {
    const product = await supabase.from("products").select("barcode").eq("id", productId).maybeSingle();
    if (product.error) throw product.error;
    const empty = product.data?.barcode ?? null;
    if (!product.data || empty?.trim()) throw new ProductWriteDeniedError("keepCode");
    const write = supabase.from("products").update({ barcode: code }).eq("id", productId);
    const { data, error } = await (empty === null ? write.is("barcode", null) : write.eq("barcode", empty)).select("id");
    if (error) throw error;
    if (data.length === 0) throw new ProductWriteDeniedError("keepCode");
}
