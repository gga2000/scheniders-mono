import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { db, rows } from "./backend";
import type { Product, Shop } from "./shop";

export const testFile = (name: string): string => path.join(__dirname, "../files", name);

/** Gives a product a main photo. */
export async function havePhoto(shop: Shop, product: Product, file = testFile("photo.jpg")): Promise<void> {
    const stored = `products/${product.id}-${randomUUID()}${path.extname(file)}`;
    const bucket = db.storage.from("product-images");
    const { error } = await bucket.upload(stored, readFileSync(file), { contentType: path.extname(file) === ".png" ? "image/png" : "image/jpeg" });
    if (error) throw error;
    await rows(db.from("products").update({ image_url: bucket.getPublicUrl(stored).data.publicUrl }).eq("id", product.id).eq("tenant_id", shop.id).select("id"));
}

/** Gives a product a clip the way the editor stores it: the file in the shop's folder, its path on the product. */
export async function haveClip(shop: Shop, product: Product, { file = testFile("clip.mp4"), seconds = 2 } = {}): Promise<string> {
    const stored = `${shop.id}/${randomUUID()}.mp4`;
    const { error } = await db.storage.from("product-clips").upload(stored, readFileSync(file), { contentType: "video/mp4" });
    if (error) throw error;
    await rows(db.from("products").update({ clip: { path: stored, seconds, sound: true } }).eq("id", product.id).select("id"));
    return stored;
}
