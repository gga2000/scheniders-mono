import { z } from "zod";

/*
 * The My work page and the top search (admin app package 4, ideas 10 and 23).
 * Both answers are built in the database (admin_my_work, admin_find in
 * 20261216040000_admin_my_work_and_find.sql) and checked here at the edge.
 */

const id = z.string().uuid();
const when = z.string();
const shopNumber = z.number().int().nullable();
const count = z.number().int().min(0);

const callItem = z.object({
  id,
  kind: z.string(),
  topic: z.string().nullable(),
  due_at: when,
  attempts: z.number().int(),
  late: z.boolean(),
  phone: z.string().nullable(),
  requested_by: z.string().nullable(),
  tenant_id: id,
  business_name: z.string(),
  display_id: shopNumber,
  trial_ends_at: when.nullable(),
  shop_status: z.string(),
  last_call: z.object({ outcome: z.string(), admin_name: z.string().nullable(), created_at: when }).nullable(),
});

const chatItem = z.object({
  id,
  tenant_id: id,
  business_name: z.string(),
  display_id: shopNumber,
  waiting_since: when,
  preview: z.string(),
  owner_name: z.string().nullable(),
  free: z.boolean(),
});

const shopItem = z.object({
  tenant_id: id,
  business_name: z.string(),
  display_id: shopNumber,
  problems: z.array(z.object({ code: z.string(), since: when.nullable().optional(), detail: z.string().nullable().optional() })),
  open_case: z.object({ id, status: z.string() }).nullable().optional(),
  last_contact_at: when.nullable().optional(),
});

const receiptItem = z.object({
  id,
  tenant_id: id,
  business_name: z.string(),
  display_id: shopNumber,
  amount_iqd: z.number(),
  method: z.string(),
  created_at: when,
  mine: z.boolean(),
});

const doneItem = z.object({
  action: z.string(),
  tenant_id: id.nullable(),
  business_name: z.string().nullable(),
  display_id: shopNumber,
  details: z.record(z.string(), z.unknown()).nullable(),
  at: when,
});

const teamMember = z.object({
  id,
  name: z.string(),
  role: z.string(),
  calls: count,
  chats: count,
  shops: count,
  receipts: count,
  done: count,
});

export const myWorkSchema = z.object({
  now: when,
  day_start: when,
  person: z.object({ id, name: z.string(), role: z.string() }).nullable(),
  calls: z.object({ count, late: count, unowned: count, items: z.array(callItem) }),
  chats: z.object({ count, items: z.array(chatItem) }),
  shops: z.object({ count, items: z.array(shopItem) }),
  receipts: z.object({ count, mine: count, items: z.array(receiptItem) }),
  done: z.object({ count, items: z.array(doneItem) }),
  team: z.array(teamMember),
});

export type MyWork = z.infer<typeof myWorkSchema>;
export type MyWorkCall = z.infer<typeof callItem>;
export type MyWorkChat = z.infer<typeof chatItem>;
export type MyWorkShop = z.infer<typeof shopItem>;
export type MyWorkReceipt = z.infer<typeof receiptItem>;
export type MyWorkDone = z.infer<typeof doneItem>;
export type MyWorkTeamMember = z.infer<typeof teamMember>;

/** What is still open on the page: the four lists' full counts. */
export function openCount(work: Pick<MyWork, "calls" | "chats" | "shops" | "receipts">): number {
  return work.calls.count + work.chats.count + work.shops.count + work.receipts.count;
}

/**
 * The day's ring: steps done against steps done plus work still open. A day
 * with nothing open and nothing done is a full ring with nothing to do, not
 * an empty one.
 */
export function dayProgress(work: Pick<MyWork, "calls" | "chats" | "shops" | "receipts" | "done">): {
  done: number;
  open: number;
  share: number;
} {
  const done = work.done.count;
  const open = openCount(work);
  const total = done + open;
  return { done, open, share: total === 0 ? 1 : done / total };
}

/** The oldest thing waiting, for the line under the ring: a late call first, then the longest chat. */
export function oldestWaiting(work: Pick<MyWork, "calls" | "chats">): { kind: "call" | "chat"; since: string } | null {
  const lateCall = work.calls.items.find((c) => c.late);
  const chat = work.chats.items[0];
  if (lateCall && (!chat || lateCall.due_at <= chat.waiting_since)) return { kind: "call", since: lateCall.due_at };
  if (chat) return { kind: "chat", since: chat.waiting_since };
  return null;
}

/* ---------------------------- top search ---------------------------- */

const foundShop = z.object({
  id,
  name: z.string(),
  number: shopNumber,
  slug: z.string().nullable(),
  city: z.string().nullable(),
  status: z.string(),
  is_demo: z.boolean(),
  phone: z.string().nullable(),
});

const foundOrder = z.object({
  id,
  order_id: z.string(),
  tenant_id: id,
  shop_name: z.string(),
  shop_number: shopNumber,
  is_demo: z.boolean(),
  customer_name: z.string().nullable(),
  phone: z.string().nullable(),
  secondary_phone: z.string().nullable(),
  city: z.string().nullable(),
  address: z.string().nullable(),
  status: z.string(),
  price: z.number(),
  delivery_fee: z.number().nullable(),
  is_return: z.boolean().nullable(),
  is_replacement: z.boolean(),
  is_test: z.boolean(),
  courier: z.string().nullable(),
  items: z.array(z.object({ name: z.string().nullable(), variant: z.string().nullable(), quantity: z.number() })),
  created_at: when,
  delivered_at: when.nullable(),
  cancelled_at: when.nullable(),
  number_hit: z.boolean(),
});

const foundCustomer = z.object({
  phone: z.string().nullable(),
  name: z.string().nullable(),
  city: z.string().nullable(),
  orders: count,
  shops: count,
  delivered: count,
  spent: z.number(),
  last_order_at: when,
  shop_list: z.array(z.object({ id, name: z.string(), number: shopNumber })),
});

export const findSchema = z.object({
  query: z.string(),
  phone_search: z.boolean(),
  shops: z.array(foundShop),
  orders: z.array(foundOrder),
  orders_more: z.boolean(),
  customers: z.array(foundCustomer),
});

export type FindResult = z.infer<typeof findSchema>;
export type FoundShop = z.infer<typeof foundShop>;
export type FoundOrder = z.infer<typeof foundOrder>;
export type FoundCustomer = z.infer<typeof foundCustomer>;

/** The shortest search the box sends: two letters for a name, any digits for a number. */
export const FIND_MIN_LENGTH = 2;

/** At most this many characters reach the database. */
export const FIND_MAX_LENGTH = 80;

/** Arabic and Persian digits read as Western ones, so «٠٧٧٠» is 0770. */
export function westernDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) & 0xf) % 10));
}

/**
 * What the box should say about a search before it runs: a phone needs six
 * digits, as the database asks (fewer finds half the country).
 */
export function findHint(query: string): "too_short" | "phone_short" | null {
  const text = westernDigits(query.trim());
  if (text.length < FIND_MIN_LENGTH) return "too_short";
  const phoneShaped = /^[\s+()0-9-]+$/.test(text);
  const digits = text.replace(/\D/g, "");
  if (phoneShaped && digits.length < 6 && digits.length >= 4) return "phone_short";
  return null;
}

/** "Envoy ×2, Fusion" from an order's lines: what the order card shows under the customer. */
export function itemsLine(items: FoundOrder["items"]): string {
  return items
    .filter((i) => i.name)
    .map((i) => {
      const name = i.variant ? `${i.name} (${i.variant})` : String(i.name);
      return i.quantity > 1 ? `${name} ×${i.quantity}` : name;
    })
    .join(", ");
}
