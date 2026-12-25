// =====================================================================
// «اطلبوا سوا»: one basket several people fill, on the server
// =====================================================================
// Rules and words: @scheniders/shared/group-basket. Here a phone starts one,
// joins it, saves its cart as its part and leaves; the page (/g/<code>), its
// chat picture and the order all read the same view of it (viewGroupBasket),
// priced from the catalogue at that minute.
//
// Who is who: a phone in the basket holds a secret in a cookie, the database
// only its hash. The link lets anyone look and join; only the cookie changes
// a part. No id of a basket or a person leaves the server.
// =====================================================================

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { z } from "zod";
import { cartLineKey, checkBoxLine, giftWrapPrice, governorateLabel, priceOrderLines, type GovernorateCode } from "@scheniders/shared";
import { basketCodeSchema, makeBasketCode } from "@scheniders/shared/basket-link";
import { GROUP_BASKET_PEOPLE, type GroupLine, type GroupState, type GroupSummary } from "@scheniders/shared/group-basket";
import { groupMark, groupOrderKey, groupPartSchema, mergeParts, shareOut } from "@scheniders/shared/group-parts";
import { submitCheckout, type SubmitCheckoutResult } from "@/app/actions/checkout";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { readBoxPieces } from "./box-pieces";
import { catalogueUnitPrice } from "./catalogue-line";
import { readShopperCatalogue } from "./shopper-catalogue";
import { storefrontAvailable } from "./storefront-stock";
import type { Tenant } from "./types";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/* ── The cookie ─────────────────────────────────────────────────────── */

const COOKIE = "fm_group";
/** Longer than a basket lives: others may keep adding to it, and a phone that says nothing meanwhile stays in it. */
const COOKIE_DAYS = 30;
const SECRET = /^[0-9a-f]{32}$/;
const hashOf = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** This phone's place in a basket of this shop. */
export interface GroupMember {
  code: string;
  secret: string;
}

/** The shop's id travels along: stores can share one host locally. `null` clears it. */
export function memberCookie(tenantId: string, member: GroupMember | null) {
  return {
    name: COOKIE,
    value: member ? `${tenantId}.${member.code}.${member.secret}` : "",
    maxAge: member ? COOKIE_DAYS * 24 * 60 * 60 : 0,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  } as const;
}

export async function groupMember(tenantId: string): Promise<GroupMember | null> {
  const [shop, code = "", secret = ""] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  return shop === tenantId && basketCodeSchema.safeParse(code).success && SECRET.test(secret) ? { code, secret } : null;
}

/* ── Reading it ─────────────────────────────────────────────────────── */

interface GroupPersonRow {
  id: string;
  name: string;
  keyHash: string;
  part: GroupLine[];
}
export interface GroupBasketRow {
  id: string;
  code: string;
  owner: string;
  /** One more with every change to who is in it and what they added. */
  version: number;
  state: GroupState;
  orderId: string | null;
  /** The person who ordered it. */
  orderedBy: string | null;
  /** The longest there first. */
  people: GroupPersonRow[];
}

const stateOf = (row: { ordered_at: string | null; expires_at: string }): GroupState =>
  row.ordered_at !== null ? "ordered" : Date.parse(row.expires_at) <= Date.now() ? "ended" : "open";

async function readBasket(svc: Svc, tenantId: string, code: string): Promise<GroupBasketRow | null> {
  if (!basketCodeSchema.safeParse(code).success) return null;
  const { data, error } = await svc
    .from("group_baskets")
    .select("id, code, owner_name, version, expires_at, order_id, ordered_at, ordered_by, group_basket_people(id, name, key_hash, items, joined_at)")
    .eq("tenant_id", tenantId)
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(`Group basket read failed: ${error.message}`);
  if (!data) return null;
  const people = [...data.group_basket_people].sort((a, b) => Date.parse(a.joined_at) - Date.parse(b.joined_at));
  return {
    id: data.id,
    code: data.code,
    owner: data.owner_name,
    version: data.version,
    state: stateOf(data),
    orderId: data.order_id,
    orderedBy: data.ordered_by,
    people: people.map((p) => ({ id: p.id, name: p.name, keyHash: p.key_hash, part: groupPartSchema.parse(p.items) })),
  };
}

/** This shop's basket with this code, or null when there is none. Read once per page. */
export const readGroupBasket = cache((tenantId: string, code: string) => readBasket(createSupabaseServiceClient(), tenantId, code));

const personOf = (basket: GroupBasketRow, member: GroupMember | null) =>
  member?.code === basket.code ? basket.people.find((p) => p.keyHash === hashOf(member.secret)) : undefined;

/** The basket's own mark of change, for a page that asks whether to read it again. */
export async function readGroupVersion(tenantId: string, code: string): Promise<{ version: number; state: GroupState } | null> {
  const { data, error } = await createSupabaseServiceClient()
    .from("group_baskets")
    .select("version, expires_at, ordered_at")
    .eq("tenant_id", tenantId)
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(`Group basket version read failed: ${error.message}`);
  return data && { version: data.version, state: stateOf(data) };
}

const piecesOf = (part: readonly GroupLine[]) => part.reduce((sum, line) => sum + line.quantity, 0);
const summaryOf = (basket: GroupBasketRow): GroupSummary => ({
  code: basket.code,
  owner: basket.owner,
  names: basket.people.map((p) => p.name),
  pieces: basket.people.reduce((sum, p) => sum + piecesOf(p.part), 0),
  version: basket.version,
});

/** The basket this phone is in, for the store's pages; a closed one until the phone has put its own cart back (useGroupSync). */
export async function memberBasket(tenantId: string): Promise<{ group: GroupSummary; state: GroupState } | null> {
  const member = await groupMember(tenantId);
  const basket = member && (await readGroupBasket(tenantId, member.code));
  return basket && personOf(basket, member) ? { group: summaryOf(basket), state: basket.state } : null;
}

/* ── What is in it ──────────────────────────────────────────────────── */

export interface GroupPiece {
  title: string;
  variant: string | null;
  image: string | null;
  /** How many this person added, and how many of them the order takes. */
  asked: number;
  quantity: number;
  /** One piece, wrap included. */
  price: number;
  unit: string | null;
  unit_step: number | null;
}
export interface GroupPerson {
  name: string;
  /** This phone's own part. */
  me: boolean;
  pieces: GroupPiece[];
  /** What this person's pieces come to, before a discount on the whole basket. */
  sum: number;
}
/** One line of the order, as the checkout takes it and as the shop's offers are counted on it. */
export interface GroupItem {
  product_id: string;
  variant_id: string | null;
  name: string;
  variant_name: string | null;
  price: number;
  quantity: number;
  box_pieces?: string[];
  gift_wrap?: true;
  gift_wrap_price?: number;
}
export interface GroupBasketView {
  people: GroupPerson[];
  items: GroupItem[];
  /** Photos of what it holds, one per product. */
  photos: { id: string; image: string | null }[];
  mark: string;
  /** What the order was placed at, once there is one. */
  order: { total: number; deliveryFee: number; discount: number; byMe: boolean; by: string | null } | null;
}

const orderItemsSchema = z.array(
  z.object({
    product_id: z.string(),
    variant_id: z.string().nullish(),
    price: z.coerce.number(),
    quantity: z.coerce.number(),
    box_pieces: z.array(z.object({ product_id: z.string() })).optional(),
    gift_wrap: z.boolean().optional(),
  }),
);
const orderLineId = (line: { product_id: string; variant_id?: string | null; box_pieces?: string[]; gift_wrap?: boolean }) =>
  `${line.product_id}:${line.variant_id ?? ""}:${cartLineKey(line) ?? ""}`;

/** The order made from it, or null when it was deleted since. */
async function readOrder(svc: Svc, tenantId: string, orderId: string) {
  const { data, error } = await svc
    .from("orders")
    .select("items, price, delivery_fee, discount_amount")
    .eq("id", orderId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`Group basket's order read failed: ${error.message}`);
  if (!data) return null;
  const lines = orderItemsSchema.parse(data.items).map((line) => ({ ...line, box_pieces: line.box_pieces?.map((p) => p.product_id) }));
  const deliveryFee = Number(data.delivery_fee ?? 0);
  return {
    lines: new Map(lines.map((line) => [orderLineId(line), line])),
    total: Number(data.price) + deliveryFee,
    deliveryFee,
    discount: Number(data.discount_amount ?? 0),
  };
}

/**
 * Everybody's pieces at this minute's prices and stock, by the checkout's own
 * rules; once it was ordered, as the order has them.
 */
export async function viewGroupBasket(tenant: Pick<Tenant, "id" | "store_config_v2">, basket: GroupBasketRow, member: GroupMember | null): Promise<GroupBasketView> {
  const svc = createSupabaseServiceClient();
  const parts = basket.people.map((p) => p.part);
  const merged = mergeParts(parts);
  const [catalogue, boxes, order] = await Promise.all([
    readShopperCatalogue(svc, tenant.id, merged, new Date()),
    readBoxPieces(svc, tenant.id, merged.flatMap((line) => line.box_pieces ?? [])),
    basket.orderId ? readOrder(svc, tenant.id, basket.orderId) : null,
  ]);
  // A product that could not be read must not look sold out.
  if (!catalogue || !boxes.rows) throw new Error("Group basket products read failed");
  const { products, variants, soldByVariant, tiers } = catalogue;
  const boxPieces = boxes.rows;
  const wrapPrice = giftWrapPrice(tenant.store_config_v2?.commerce?.gift_wrap);

  const now = merged.map((line) => {
    const product = products.get(line.product_id);
    const base = catalogueUnitPrice(line, product, variants, soldByVariant);
    if (!product || base === null || storefrontAvailable(product) <= 0) return { taken: 0, base: 0 };
    const isBox = typeof product.box_slots === "number" || line.box_pieces !== undefined;
    if (isBox && checkBoxLine(product, line.box_pieces ?? [], boxPieces)) return { taken: 0, base };
    return { taken: Math.min(line.quantity, 100, product.storefront_stock ?? 100), base };
  });
  const goods = priceOrderLines(
    merged.map((line, i) => ({
      productId: line.product_id,
      basePrice: now[i].base,
      quantity: now[i].taken,
      shownPrice: now[i].base,
      tiers: tiers.get(line.product_id),
    })),
    null,
  );
  const wrapOf = (line: GroupLine) => (line.gift_wrap && !line.box_pieces ? (wrapPrice ?? 0) : 0);
  const placed = merged.map((line) => order?.lines.get(orderLineId(line)));
  const taken = merged.map((_, i) => (order ? (placed[i]?.quantity ?? 0) : now[i].taken));
  const prices = merged.map((line, i) => (order ? (placed[i]?.price ?? 0) : goods[i] + wrapOf(line)));

  const looks = merged.map((line) => {
    const product = products.get(line.product_id);
    const variant = line.variant_id ? variants.get(line.variant_id) : undefined;
    return {
      title: product?.display_name?.trim() || product?.name || "",
      variant: variant?.name?.trim() || null,
      image: variant?.image_url || product?.image_url || null,
      unit: product?.sell_unit ?? null,
      unit_step: product?.unit_step ?? null,
    };
  });
  const shares = shareOut(parts, merged, taken);
  const me = personOf(basket, member);
  const people = basket.people.map((person, n): GroupPerson => {
    // A product the shop deleted has no name to show.
    const pieces = shares[n].filter(({ at }) => looks[at].title !== "").map(({ at, asked, quantity }) => ({ ...looks[at], asked, quantity, price: prices[at] }));
    return { name: person.name, me: person === me, pieces, sum: pieces.reduce((sum, p) => sum + p.price * p.quantity, 0) };
  });
  const left = merged.flatMap((line, i) => (taken[i] > 0 ? [{ line, i }] : []));
  return {
    people,
    items: left.map(({ line, i }) => ({
      product_id: line.product_id,
      variant_id: line.variant_id,
      name: looks[i].title,
      variant_name: looks[i].variant,
      price: prices[i],
      quantity: taken[i],
      ...(line.box_pieces ? { box_pieces: line.box_pieces } : {}),
      ...(line.gift_wrap ? { gift_wrap: true as const, gift_wrap_price: wrapOf(line) } : {}),
    })),
    photos: [...new Map(left.map(({ line, i }) => [line.product_id, { id: line.product_id, image: looks[i].image }])).values()],
    mark: groupMark(merged, taken, prices),
    order: order && {
      total: order.total,
      deliveryFee: order.deliveryFee,
      discount: order.discount,
      byMe: me !== undefined && me.id === basket.orderedBy,
      by: basket.people.find((p) => p.id === basket.orderedBy)?.name ?? null,
    },
  };
}

/* ── Coming, adding, leaving ────────────────────────────────────────── */

export type GroupChange =
  /** `member` when this phone has a new place: its cookie. */
  | { kind: "in"; group: GroupSummary; member: GroupMember }
  | { kind: "closed"; why: Exclude<GroupState, "open"> }
  | { kind: "full" };

/** The database's own no (20261225121000_group_baskets.sql). */
const CLOSED_HINT = "GROUP_BASKET_CLOSED";
const FULL_HINT = "GROUP_BASKET_FULL";

/** It closed while this phone was changing it: ordered, or its time is over. */
async function closedNow(svc: Svc, tenantId: string, code: string): Promise<GroupChange> {
  const now = await readBasket(svc, tenantId, code);
  return { kind: "closed", why: now?.state === "ordered" ? "ordered" : "ended" };
}

const newMember = (code: string): GroupMember => ({ code, secret: randomBytes(16).toString("hex") });

/** What a phone is told after its change, with whatever the others did meanwhile. */
async function inNow(svc: Svc, tenantId: string, member: GroupMember): Promise<GroupChange> {
  const basket = await readBasket(svc, tenantId, member.code);
  return basket && personOf(basket, member) ? { kind: "in", member, group: summaryOf(basket) } : { kind: "closed", why: "ended" };
}

/** This phone's cart becomes a basket others can add to. */
export async function startGroup(tenantId: string, name: string, part: GroupLine[], at: number): Promise<GroupChange> {
  const svc = createSupabaseServiceClient();
  await leaveGroup(tenantId);
  const member = newMember(makeBasketCode());
  const id = randomUUID();
  const made = await svc.from("group_baskets").insert({ id, tenant_id: tenantId, code: member.code, owner_name: name });
  if (made.error) throw new Error(`Group basket not made: ${made.error.message}`);
  const first = await svc.from("group_basket_people").insert({ basket_id: id, key_hash: hashOf(member.secret), name, items: part, items_at: at });
  if (first.error) throw new Error(`Group basket's first person not saved: ${first.error.message}`);
  return inNow(svc, tenantId, member);
}

/** This phone comes into somebody's basket, with nothing in it yet. */
export async function joinGroup(tenantId: string, code: string, name: string): Promise<GroupChange> {
  const svc = createSupabaseServiceClient();
  const [basket, before] = await Promise.all([readBasket(svc, tenantId, code), groupMember(tenantId)]);
  if (basket?.state !== "open") return { kind: "closed", why: basket?.state ?? "ended" };
  // A second tap, or a page that was open before this phone came in.
  if (before && personOf(basket, before)) return { kind: "in", member: before, group: summaryOf(basket) };
  if (basket.people.length >= GROUP_BASKET_PEOPLE) return { kind: "full" };
  // Out of the other basket first: nobody there pays for pieces that went along.
  await leaveGroup(tenantId);
  const member = newMember(code);
  const { error } = await svc.from("group_basket_people").insert({ basket_id: basket.id, key_hash: hashOf(member.secret), name });
  if (error?.hint === FULL_HINT) return { kind: "full" };
  if (error?.hint === CLOSED_HINT) return closedNow(svc, tenantId, code);
  if (error) throw new Error(`Group basket not joined: ${error.message}`);
  return inNow(svc, tenantId, member);
}

/**
 * Saves this phone's cart as its part of the basket `code`; a cart older than
 * the last one saved changes nothing. A phone that is not in it any more is
 * told what became of it.
 */
export async function savePart(tenantId: string, code: string, part: GroupLine[], at: number): Promise<GroupChange> {
  const svc = createSupabaseServiceClient();
  const [basket, member] = await Promise.all([readBasket(svc, tenantId, code), groupMember(tenantId)]);
  if (basket?.state !== "open") return { kind: "closed", why: basket?.state ?? "ended" };
  const me = personOf(basket, member);
  if (!member || !me) return { kind: "closed", why: "ended" };
  const { error } = await svc.from("group_basket_people").update({ items: part, items_at: at }).eq("id", me.id).lt("items_at", at);
  if (error?.hint === CLOSED_HINT) return closedNow(svc, tenantId, code);
  if (error) throw new Error(`Group basket part not saved: ${error.message}`);
  return inNow(svc, tenantId, member);
}

/** This phone goes its own way, and its pieces with it: out of the basket `code`, or of whichever it is in. A closed basket stays as it was ordered. */
export async function leaveGroup(tenantId: string, code?: string): Promise<void> {
  const svc = createSupabaseServiceClient();
  const member = await groupMember(tenantId);
  if (!member || (code !== undefined && code !== member.code)) return;
  const basket = await readBasket(svc, tenantId, member.code);
  const me = basket && personOf(basket, member);
  if (!me || basket.state !== "open") return;
  const { error } = await svc.from("group_basket_people").delete().eq("id", me.id);
  if (error && error.hint !== CLOSED_HINT) throw new Error(`Group basket not left: ${error.message}`);
}

/* ── Ordering it ────────────────────────────────────────────────────── */

export interface GroupOrder {
  /** The mark of what the person who orders was shown. */
  mark: string;
  name: string;
  phone: string;
  address: string;
  governorate: GovernorateCode;
  /** The total on the button: an order that comes to more is not placed. */
  shownTotal: number;
  offersShown?: string[];
  couponCode?: string;
  eventId: string;
}
export type GroupOrderAnswer =
  /** Nothing is placed: the page has something else to show first. */
  | { kind: "stale"; why: "changed" | "ordered" | "ended" }
  | { kind: "answered"; items: GroupItem[]; result: SubmitCheckoutResult };

/**
 * One order of everybody's pieces, by one person of the basket, through the
 * store's own checkout. Its key names the basket, the person and the version
 * they saw: the database places it only while that is still the basket, and
 * the same person asking again gets the same order.
 */
export async function orderGroupBasket(tenantId: string, order: GroupOrder): Promise<GroupOrderAnswer> {
  const svc = createSupabaseServiceClient();
  const [member, tenantRead] = await Promise.all([
    groupMember(tenantId),
    svc.from("tenants").select("id, store_config_v2").eq("id", tenantId).maybeSingle(),
  ]);
  if (tenantRead.error) throw new Error(`Group basket's store read failed: ${tenantRead.error.message}`);
  // The generated types know the settings only as JSON.
  const tenant = tenantRead.data as unknown as Pick<Tenant, "id" | "store_config_v2"> | null;
  if (!member || !tenant) return { kind: "stale", why: "ended" };

  let version = 0;
  const attempt = async (): Promise<GroupOrderAnswer> => {
    const basket = await readBasket(svc, tenantId, member.code);
    const me = basket && personOf(basket, member);
    if (!me || basket.state === "ended") return { kind: "stale", why: "ended" };
    // Their own order's answer was lost on the way: the same key gives it again.
    const again = basket.state === "ordered";
    if (again && basket.orderedBy !== me.id) return { kind: "stale", why: "ordered" };

    const { items, mark } = await viewGroupBasket(tenant, basket, member);
    if (items.length === 0 || (!again && mark !== order.mark)) return { kind: "stale", why: "changed" };
    version = basket.version;
    const result = await submitCheckout({
      tenantId,
      idempotencyKey: groupOrderKey(basket.id, me.id, version),
      couponCode: order.couponCode,
      purchaseEventId: order.eventId,
      offersShown: order.offersShown,
      shownTotal: order.shownTotal,
      customer: {
        customer_name: order.name,
        phone: order.phone,
        governorate_code: order.governorate,
        city: governorateLabel(order.governorate, "ar"),
        address_details: order.address,
      },
      items: items.map(({ gift_wrap_price: _price, ...item }) => item),
    });
    // A price or a stock that moved in this very second.
    return result.issues ? { kind: "stale", why: "changed" } : { kind: "answered", items, result };
  };

  const answer = await attempt();
  if (answer.kind === "stale" || answer.result.success) return answer;
  // A no may mean that somebody added a piece, or ordered it all, while this order was on its way.
  const now = await readBasket(svc, tenantId, member.code);
  return now?.state === "open" && now.version === version ? answer : attempt();
}
