import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { orderPageGrants } from "@/lib/order-page";
import { CatalogueReadError, loadShopProducts } from "@/lib/order-page-catalogue";
import type { PickerProduct } from "@/lib/order-page-view";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// What the order page's pickers list: the store's products at this visitor's
// price, or one product with its sizes (?product=…). Only for a browser that
// holds an order at this store; the numbers are a display, every change
// prices itself again on the server.

const querySchema = z.object({ tenant_id: z.string().uuid(), product: z.string().uuid().nullable() });

export async function GET(req: Request): Promise<NextResponse> {
  const params = new URL(req.url).searchParams;
  const query = querySchema.safeParse({ tenant_id: params.get("tenant_id"), product: params.get("product") });
  if (!query.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const grants = await orderPageGrants(query.data.tenant_id);
  if (!grants.some((g) => g.level === "full")) return NextResponse.json({ error: "gone" }, { status: 404 });
  try {
    const products = await loadShopProducts(createSupabaseServiceClient(), query.data.tenant_id, query.data.product ?? undefined);
    const picker = products.map(
      (p): PickerProduct => ({
        id: p.id,
        name: p.name,
        image_url: p.image_url,
        price: p.price,
        variants: p.variants.map((v) => ({ id: v.id, name: v.name, price: v.price })),
      }),
    );
    return NextResponse.json({ products: picker }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (!(e instanceof CatalogueReadError)) throw e;
    console.error("[my-order/products]", e.message);
    return NextResponse.json({ error: "server" }, { status: 503 });
  }
}
