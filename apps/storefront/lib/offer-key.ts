import { cookies } from "next/headers";
import { z } from "zod";
import { offerRuleFromRow, type OfferKey } from "@scheniders/shared";
import { cachedRead } from "./cached-read";
import { createSupabaseServiceClient, type ReadHealth } from "./supabase/server";

// =====================================================================
// The code or link a shopper came with
// =====================================================================
// A code (public.offer_codes) opens one of the shop's offers, belongs to a
// creator or partner, or both. It is typed («عندك كود؟») or opened as a link
// (/o/<code>). Either way the browser keeps only the code, in a cookie; what
// it gives is read from the database on every page and again at checkout,
// where create_storefront_order also holds its limits under the order lock.
//
// A second cookie names offers this browser may not get again (its phone
// used them, or they ran out while the page was cached), so a refused order
// shows the price that holds.
// =====================================================================

export const KEY_COOKIE = "sb_key";
export const OFF_COOKIE = "sb_off";
/** A creator is credited for an order up to 30 days after the visit. */
const KEY_MAX_AGE = 60 * 60 * 24 * 30;
const OFF_MAX_AGE = 60 * 60 * 24;
const OFF_LIMIT = 10;
const CODE = /^[A-Za-z0-9_-]{2,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Cookie {
  name: string;
  value: string;
  maxAge: number;
  path: "/";
  sameSite: "lax";
  httpOnly: true;
  secure: boolean;
}

const cookie = (name: string, value: string, maxAge: number): Cookie => ({
  name,
  value,
  maxAge,
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
});

export const isOfferCode = (code: string): boolean => CODE.test(code);

/** The shop's id travels with the code: stores can share one host locally. */
export const keyCookie = (tenantId: string, code: string): Cookie => cookie(KEY_COOKIE, `${tenantId}.${code}`, KEY_MAX_AGE);
export const noKeyCookie = (): Cookie => cookie(KEY_COOKIE, "", 0);
export const offCookie = (offerIds: readonly string[]): Cookie =>
  cookie(OFF_COOKIE, [...new Set(offerIds)].slice(-OFF_LIMIT).join("."), OFF_MAX_AGE);

export interface VisitorOffers {
  code: string | null;
  off: ReadonlySet<string>;
}

export function readVisitorOffers(tenantId: string, get: (name: string) => string | undefined): VisitorOffers {
  const [shop, code] = (get(KEY_COOKIE) ?? "").split(".");
  return {
    code: shop === tenantId && code !== undefined && CODE.test(code) ? code : null,
    off: new Set((get(OFF_COOKIE) ?? "").split(".").filter((id) => UUID.test(id)).slice(0, OFF_LIMIT)),
  };
}

export async function visitorOffers(tenantId: string): Promise<VisitorOffers> {
  const jar = await cookies();
  return readVisitorOffers(tenantId, (name) => jar.get(name)?.value);
}

const answerSchema = z.object({
  code_id: z.string(),
  code: z.string(),
  kind: z.enum(["code", "link"]),
  partner_name: z.string().nullable(),
  landing_slug: z.string().nullable(),
  state: z.enum(["live", "off", "ended", "used_up"]),
  left: z.number().nullable(),
  offer: z
    .object({
      id: z.string(),
      scope_kind: z.string(),
      group_id: z.string().nullable(),
      product_ids: z.array(z.string()).nullable(),
      min_subtotal_iqd: z.number().nullable(),
      min_pieces: z.number().nullable(),
      governorates: z.array(z.string()).nullable(),
      reward_kind: z.string(),
      reward_value: z.number().nullable(),
      is_active: z.boolean(),
      combines: z.boolean(),
      starts_at: z.string().nullable(),
      ends_at: z.string().nullable(),
    })
    .nullable(),
  group_product_ids: z.array(z.string()).nullable(),
});

export interface OfferKeyAnswer {
  /** The code as the store may use it now; null when it no longer works. */
  key: OfferKey | null;
  code: string;
  kind: "code" | "link";
  codeId: string;
  landingSlug: string | null;
  /** The offer it opened no longer runs. */
  over: boolean;
}

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** What a code gives in this shop now. `null` = no such code. */
export async function readOfferKey(svc: Svc, tenantId: string, code: string, health?: ReadHealth): Promise<OfferKeyAnswer | null> {
  if (!CODE.test(code)) return null;
  const { data, error } = await svc.rpc("store_offer_key", { _tenant_id: tenantId, _code: code });
  if (error) {
    console.error("[offer-key] read failed:", error.message);
    if (health) health.failed = true;
    return null;
  }
  if (data === null) return null;
  const parsed = answerSchema.safeParse(data);
  if (!parsed.success) {
    console.error("[offer-key] unreadable answer:", parsed.error.message);
    return null;
  }
  const a = parsed.data;
  const rule = a.offer ? offerRuleFromRow(a.offer) : null;
  const running = rule !== null && rule.isActive && !(rule.endsAt && Date.parse(rule.endsAt) <= Date.now());
  // A code whose own offer is over still credits its partner.
  const works = a.state === "live" && (running || a.partner_name !== null || a.kind === "link");
  return {
    code: a.code,
    kind: a.kind,
    codeId: a.code_id,
    landingSlug: a.landing_slug,
    over: a.state !== "live" || (a.offer !== null && !running),
    key: works
      ? {
          codeId: a.code_id,
          code: a.code,
          partnerName: a.partner_name,
          rule: running ? rule : null,
          group: running && rule.scope.kind === "group" ? { id: rule.scope.groupId, productIds: a.group_product_ids ?? [] } : null,
          left: a.left,
        }
      : null,
  };
}

/** The same for pages: a short cache, since every page view of a shopper
 *  who came with a code asks. */
export const offerKeyForPages = (tenantId: string, code: string): Promise<OfferKeyAnswer | null> =>
  cachedRead(["offer-key", tenantId, code.toLowerCase()], { revalidate: 30, tags: ["store-offers"] }, (health) =>
    readOfferKey(createSupabaseServiceClient(health), tenantId, code, health),
  );
