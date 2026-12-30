import { createHash } from "node:crypto";
import { cachedRead } from "./cached-read";
import { currentVisitorKey } from "./price-tests";
import { createSupabaseServiceClient } from "./supabase/server";

// =====================================================================
// Fair photo tests on the storefront.
// =====================================================================
// While a merchant tests a new main photo against the one before it, half
// of the shop's visitors see the old one everywhere: the product page,
// cards, categories. Which half a visitor is in never changes, and the
// database counts them the same way (public.photo_test_shows_old), so the
// two must stay equal: lib/photo-tests.test.ts and the photo-edits database
// test hold the same example. The tests are read with the service role (they
// are not public data) and cached for 60 s like the catalogue.
// =====================================================================

export interface RunningPhotoTest {
  id: string;
  product_id: string;
  old_url: string;
  new_url: string;
}

/** A failed read answers "no test": every visitor sees the shop's own main
 *  photo, and `health` keeps that answer out of the 60 s cache. */
function runningPhotoTests(tenantId: string): Promise<RunningPhotoTest[]> {
  return cachedRead(["photo-tests", tenantId], { revalidate: 60, tags: ["photo-tests"] }, async (health) => {
    const { data, error } = await createSupabaseServiceClient(health)
      .from("product_photo_changes")
      .select("id, product_id, old_url, new_url")
      .eq("tenant_id", tenantId)
      .not("test_started_at", "is", null)
      .is("test_ended_at", null)
      .is("ended_at", null);
    if (error) {
      console.error("[photo-tests]", error.message);
      health.failed = true;
      return [];
    }
    return data;
  });
}

export function photoTestShowsOld(testId: string, visitorKey: string): boolean {
  return createHash("md5").update(`${testId}:${visitorKey}`).digest()[0] < 128;
}

/** product_id → the test whose old photo this visitor sees. */
export function oldPhotosFor(tests: readonly RunningPhotoTest[], visitorKey: string | undefined): Map<string, RunningPhotoTest> {
  if (!visitorKey) return new Map();
  return new Map(tests.filter((test) => photoTestShowsOld(test.id, visitorKey)).map((test) => [test.product_id, test]));
}

const photosOfVisitor = async (tenantId: string): Promise<Map<string, RunningPhotoTest>> => {
  const tests = await runningPhotoTests(tenantId);
  return tests.length === 0 ? new Map() : oldPhotosFor(tests, await currentVisitorKey());
};

/** The products with the main photo this visitor's half sees. */
export async function withVisitorPhotos<P extends { id: string; image_url: string | null }>(tenantId: string, products: P[]): Promise<P[]> {
  if (products.length === 0) return products;
  const old = await photosOfVisitor(tenantId);
  if (old.size === 0) return products;
  return products.map((product) => {
    const test = old.get(product.id);
    return test && product.image_url === test.new_url ? { ...product, image_url: test.old_url } : product;
  });
}

/** A product's strip of photos for the same visitor: the old photo stands
 *  where the new one is, once. */
export const oldInStrip = (images: readonly string[], test: RunningPhotoTest): string[] => [
  ...new Set(images.map((url) => (url === test.new_url ? test.old_url : url))),
];

export async function withVisitorStrip(tenantId: string, productId: string, images: string[]): Promise<string[]> {
  const test = (await photosOfVisitor(tenantId)).get(productId);
  return test ? oldInStrip(images, test) : images;
}
