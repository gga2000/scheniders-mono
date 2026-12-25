import { NextResponse } from "next/server";
import { z } from "zod";
import {
  IRAQ_GOVERNORATES,
  SUPPORTED_LOCALES,
  normalizeIraqiMobile,
  type GovernorateCode,
  type LocaleCode,
} from "@scheniders/shared";
import { captureCart } from "@/lib/cart-capture";
import { resolveStoreTenant } from "@/lib/route-guards";
import { storeKeyFromRequest } from "@/lib/store-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Half-filled phone capture. The storefront beacons this when a shopper
// has typed a valid phone on an order form and has not ordered yet. One
// live row per (tenant, phone). Staff work it from the orders «متروكة» tab.
// An automatic WhatsApp may only ever go to a row that carries consent_at.
//
// This route is unauthenticated by nature and writes with the service role,
// so everything it stores is decided on the server (lib/cart-capture: the
// lines, their names and prices, the delivery fee, the volume caps). Here:
//   * the store comes from the request's host (lib/store-host), never from
//     the body, and must be publicly live. A draft-view session is the
//     merchant, so nothing is captured.
//   * a limiter outage answers 429, not 503.
//   * consent is recorded when the caller sends a consent line, as
//     consent_at + a version hash of that text (consentVersion, shared with
//     the sweep so both normalize the line the same way). The text is the
//     caller's claim: nothing here checks it against the line this store's
//     config renders. The automatic reminder is OFF; before it is turned on,
//     the sweep has to accept only versions of the configured line.
//   * what a capture does to an existing (store, phone) row, including one
//     an order already recovered, is decided atomically in SQL
//     (capture_storefront_cart, migrations 20261022000000 and
//     20261102130820).

const GOVERNORATE_CODES = IRAQ_GOVERNORATES.map((g) => g.code) as [
  GovernorateCode,
  ...GovernorateCode[],
];
const LOCALE_CODES = SUPPORTED_LOCALES as [LocaleCode, ...LocaleCode[]];

/**
 * Tenant statuses whose storefront is publicly live, as the checkout's gate
 * (lib/tenant-order-gate). A paused ("limited") shop is one: paused for
 * something else it still takes the order, and paused for orders the checkout
 * keeps the refused cart as a lead too.
 */
const LIVE_TENANT_STATUSES: ReadonlySet<string> = new Set(["active", "trial", "limited"]);

// Names and prices are not read from the client. Zod strips any it sends.
const itemSchema = z.object({
  product_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
  quantity: z.number().int().min(1).max(100),
});

const bodySchema = z.object({
  phone: z.string().min(1).max(40),
  items: z.array(itemSchema).min(1).max(50),
  governorate: z.enum(GOVERNORATE_CODES).optional().catch(undefined),
  // Like governorate: an unknown value is dropped, not stored or refused.
  locale: z.enum(LOCALE_CODES).optional().catch(undefined),
  /** The consent line exactly as the shopper saw it under the phone field. */
  consent_text: z.string().trim().min(1).max(300).optional(),
  // What the shopper has typed so far, for the abandoned-checkout card the
  // capture becomes. Too long or malformed is dropped, not refused: a lost
  // name must never cost the phone.
  customer_name: z.string().trim().min(1).max(120).optional().catch(undefined),
  address: z.string().trim().min(1).max(300).optional().catch(undefined),
});

export async function POST(req: Request): Promise<NextResponse> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart" }, { status: 400 });
  }
  const { items, governorate, locale, consent_text, customer_name, address } = parsed.data;

  // A malformed phone means we can never reach them. This is a silent
  // no-op, so the client beacon never surfaces an error.
  const phone = normalizeIraqiMobile(parsed.data.phone);
  if (!phone) {
    return NextResponse.json({ success: true, skipped: "phone" });
  }

  const storeKey = storeKeyFromRequest(req.headers);
  if (!storeKey) {
    return NextResponse.json({ error: "Unknown store" }, { status: 400 });
  }
  const tenant = await resolveStoreTenant(storeKey);
  if (!tenant || !LIVE_TENANT_STATUSES.has(tenant.status)) {
    return NextResponse.json({ error: "Unknown store" }, { status: 404 });
  }
  if (tenant.is_draft_view) {
    return NextResponse.json({ success: true, skipped: "draft" });
  }

  const outcome = await captureCart(
    req.headers,
    { id: tenant.id, shipping: tenant.store_config_v2?.commerce?.shipping },
    {
      phone,
      items,
      governorate,
      locale,
      consentText: consent_text,
      customerName: customer_name,
      address,
    },
  );
  switch (outcome.kind) {
    case "stored":
      return NextResponse.json({ success: true });
    case "recovered":
      return NextResponse.json({ success: true, skipped: "recovered" });
    case "no_items":
      return NextResponse.json({ success: true, skipped: "items" });
    case "limited":
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(outcome.retryAfterSeconds) } },
      );
    case "failed":
      return NextResponse.json({ error: "Capture failed" }, { status: 500 });
  }
}
