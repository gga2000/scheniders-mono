import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { canPreviewDraft } from "@/lib/preview-access";
import { resolvePreviewTenant } from "@/lib/preview-tenant";
import { listProductsByKeys } from "@/lib/queries";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  tenant: z.string().min(1),
  token: z.string().min(1),
  keys: z.array(z.string().min(1).max(200)).min(1).max(100),
});

/**
 * GET /api/preview-products?tenant={key}&token={preview token}&key={id or slug}…
 *
 * The products a merchant has just picked in the store editor, for the canvas
 * that did not load with them (it loads what the store's own page does). The
 * same gate as the preview itself, and only what shoppers can see.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const params = req.nextUrl.searchParams;
  const parsed = querySchema.safeParse({ tenant: params.get("tenant"), token: params.get("token"), keys: params.getAll("key") });
  if (!parsed.success) return NextResponse.json({ error: "invalid_query" }, { status: 400 });

  const tenant = await resolvePreviewTenant(parsed.data.tenant);
  if (!tenant || !canPreviewDraft(parsed.data.token, tenant.id)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const products = await listProductsByKeys(tenant.id, parsed.data.keys, { withReviews: true, withAttributes: true });
  return NextResponse.json({ products });
}
