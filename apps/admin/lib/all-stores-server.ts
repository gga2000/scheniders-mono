import { NextResponse } from "next/server";
import { z } from "zod";
import type { createAdminClient } from "./admin-supabase";
import { CUSTOMERS_PAGE, ORDERS_PAGE, ORDER_GROUPS, RANGES, SEGMENTS, SORTS } from "./all-stores";

/*
 * The All stores routes' side (build plan package 5): read the page's
 * filters from the address, call one database function, answer what it
 * returns. Every count, mask and join happens in the database, so the API's
 * 1,000-row cap never cuts a number short.
 */

type Db = ReturnType<typeof createAdminClient>;

const UUID = z.string().uuid();
const optionalUuid = UUID.nullable();
const text = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));

const ordersQuery = z.object({
  shop: optionalUuid,
  gov: text(8),
  group: z.enum([...ORDER_GROUPS, "returns"]).nullable(),
  q: text(80),
  range: z.enum(RANGES).nullable().transform((v) => v ?? "today"),
  before_at: z.string().datetime({ offset: true }).nullable(),
  before_id: optionalUuid,
  limit: z.coerce.number().int().min(1).max(100).nullable().transform((v) => v ?? ORDERS_PAGE),
});

const stripQuery = ordersQuery.pick({ shop: true, gov: true, range: true });

const customersQuery = z.object({
  q: text(80),
  gov: text(8),
  shop: optionalUuid,
  segment: z.enum(SEGMENTS).nullable(),
  sort: z.enum(SORTS).nullable().transform((v) => v ?? "spent"),
  dir: z.enum(["asc", "desc"]).nullable().transform((v) => v ?? "desc"),
  offset: z.coerce.number().int().min(0).max(100_000).nullable().transform((v) => v ?? 0),
});

/** Every named key of `schema` from the address; a missing one is null. */
function fromUrl<T extends z.ZodObject<z.ZodRawShape>>(schema: T, url: string) {
  const params = new URL(url).searchParams;
  const raw = Object.fromEntries(Object.keys(schema.shape).map((key) => [key, params.get(key)]));
  return schema.safeParse(raw);
}

export function badRequest(error: z.ZodError): NextResponse {
  const issue = error.issues[0];
  return NextResponse.json({ error: `${issue?.path.join(".") || "query"}: ${issue?.message ?? "not valid"}` }, { status: 400 });
}

export function parseOrdersQuery(url: string) {
  return fromUrl(ordersQuery, url);
}
export function parseStripQuery(url: string) {
  return fromUrl(stripQuery, url);
}
export function parseCustomersQuery(url: string) {
  return fromUrl(customersQuery, url);
}

/** One function's jsonb answer; an error from the database is thrown for the route's 500. */
async function call(db: Db, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw error;
  return data;
}

export function readOrders(db: Db, q: z.infer<typeof ordersQuery>) {
  // before_at and before_id go together: the stream pages by (time, id).
  const keyset = q.before_at && q.before_id;
  return call(db, "admin_all_orders", {
    _tenant_id: q.shop,
    _gov: q.gov,
    _group: q.group,
    _search: q.q,
    _range: q.range,
    _before_at: keyset ? q.before_at : null,
    _before_id: keyset ? q.before_id : null,
    _limit: q.limit,
  });
}

export function readStrip(db: Db, q: z.infer<typeof stripQuery>) {
  return call(db, "admin_all_orders_strip", { _tenant_id: q.shop, _gov: q.gov, _range: q.range });
}

export function readShops(db: Db) {
  return call(db, "admin_all_stores_shops", {});
}

export function readCustomersSummary(db: Db) {
  return call(db, "admin_customers_summary", {});
}

export function readCustomers(db: Db, q: z.infer<typeof customersQuery>) {
  return call(db, "admin_customers_list", {
    _search: q.q,
    _gov: q.gov,
    _tenant_id: q.shop,
    _segment: q.segment,
    _sort: q.sort,
    _desc: q.dir === "desc",
    _limit: CUSTOMERS_PAGE,
    _offset: q.offset,
  });
}

export function readCustomer(db: Db, key: string) {
  return call(db, "admin_customer_detail", { _key: key });
}

/* ---------- Writes: the database checks the super admin and writes the staff log ---------- */

/** Show the full numbers of one person (key) or of one order (order_id). */
export const revealBody = z
  .object({ key: UUID.nullable().optional(), order_id: UUID.nullable().optional() })
  .refine((v) => Boolean(v.key) !== Boolean(v.order_id), { message: "Name one person or one order" });
export const samePersonBody = z.object({ a: UUID, b: UUID }).refine((v) => v.a !== v.b, {
  message: "Pick two different people",
});

type Actor = { id: string; email?: string | null };

/** What a write function's raised error means for the page; null for anything else, which is the route's 500. */
export function writeFailure(error: unknown): NextResponse | null {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  if (code === "42501") return NextResponse.json({ error: "Only a super admin can do this" }, { status: 403 });
  if (code === "P0002") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (code === "22023") return NextResponse.json({ error: "Nothing to change" }, { status: 409 });
  return null;
}

export function reveal(db: Db, actor: Actor, key: string | null, orderId: string | null) {
  return call(db, "admin_customer_reveal", {
    _admin_user_id: actor.id,
    _actor_email: actor.email ?? null,
    _key: key,
    _order_id: orderId,
  });
}

export function samePerson(db: Db, actor: Actor, a: string, b: string) {
  return call(db, "admin_customer_same_person", {
    _admin_user_id: actor.id,
    _actor_email: actor.email ?? null,
    _key_a: a,
    _key_b: b,
  });
}

export function undoSamePerson(db: Db, actor: Actor, linkId: string) {
  return call(db, "admin_customer_same_person_undo", {
    _admin_user_id: actor.id,
    _actor_email: actor.email ?? null,
    _link_id: linkId,
  });
}
