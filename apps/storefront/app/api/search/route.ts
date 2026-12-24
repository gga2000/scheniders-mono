import { NextResponse } from "next/server";
import { searchEntries } from "@scheniders/sections/helpers/live-search";
import { listProducts } from "@/lib/queries";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { resolveStoreTenant } from "@/lib/route-guards";
import { storeKeyFromRequest } from "@/lib/store-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/search: the store's products as the short list the menu's search
// box filters while the shopper types (helpers/live-search). One answer per
// visit to the box, not one per letter. The same visible products at the
// same prices as /search; the store is the one whose page asked (its host,
// or /s/<slug> on the root domain), never a parameter.

const LISTS_PER_IP = 60;
const WINDOW_SECONDS = 600;

export async function GET(req: Request): Promise<NextResponse> {
  const ip = clientIp(req.headers);
  if (ip !== "unknown") {
    // Fail-open: public data, and without this list the box still searches.
    const cap = await consumeRateLimit(`search-list:ip:${ip}`, LISTS_PER_IP, WINDOW_SECONDS, "fail-open");
    if (!cap.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const storeKey = storeKeyFromRequest(req.headers);
  const tenant = storeKey ? await resolveStoreTenant(storeKey) : null;
  if (!tenant) return NextResponse.json({ error: "Unknown store" }, { status: 404 });

  const products = await listProducts(tenant.id, { withAttributes: true });
  const locale = tenant.store_config_v2?.default_locale ?? "ar";
  // Private: a price test gives each visitor their own price.
  return NextResponse.json({ entries: searchEntries(products, locale) }, { headers: { "Cache-Control": "private, no-store" } });
}
