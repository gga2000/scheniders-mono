import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { canPreviewDraft } from "@/lib/preview-access";
import { sameOriginTarget } from "@/lib/same-origin";
import { freshenStore, getTenantForPreview } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  tenant: z.string().min(1),
  token: z.string().min(1),
  /** Same-origin path to land on. Anything else falls back to "/". */
  to: z.string().optional(),
});

/**
 * GET /api/store-fresh?tenant={slug}&token={preview token}&to={path}
 *
 * The link a merchant opens their shop with right after changing its look
 * (/store/looks in the merchant app): it drops the shop's cached copy first,
 * so they and everyone after them see the shop as it is now. Nothing else
 * about the visit differs from a customer's. For the holder of the shop's
 * preview token, as anyone else could keep the shop from being served fast.
 */
export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) return NextResponse.json({ error: "invalid_query" }, { status: 400 });
  const { tenant: slug, token, to } = parsed.data;

  const tenant = await getTenantForPreview(slug);
  if (!tenant || !canPreviewDraft(token, tenant.id)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await freshenStore(tenant);
  return NextResponse.redirect(sameOriginTarget(to, req.nextUrl.origin), 303);
}
