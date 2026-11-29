import { beforeEach, describe, expect, it, vi } from "vitest";
import { slotInstant } from "@scheniders/shared";
import { createFakeSupabase, type FakeSupabaseOptions, type Row } from "@/lib/testing/fake-supabase";

// =====================================================================
// submitBooking / readAvailability (T10): the server re-derives every
// service, minute, price and rule, and the database guard decides a race.
// =====================================================================

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.7" })) }));
vi.mock("@/lib/checkout-bot-check", () => ({ checkoutIsBot: vi.fn(async () => false) }));
vi.mock("@/lib/checkout-rate-limit", () => ({ checkoutRateLimited: vi.fn(async () => null) }));

import { readAvailability, submitBooking } from "./booking-server";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { checkoutRateLimited } from "@/lib/checkout-rate-limit";

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const CUT = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const NAILS = "b1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const BAG = "c1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const ZAHRAA = "d1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const AYA = "e1b2c3d4-e5f6-4789-ab12-cd34ef567890";
const BOOKED = "11111111-1111-4111-8111-111111111111";

const DAY = { open: "10:00", close: "20:00" };
const HOURS = { sat: DAY, sun: DAY, mon: DAY, tue: DAY, wed: DAY, thu: DAY, fri: null };
// Sunday 29 Nov 2026, 08:00 Baghdad; Monday is the 30th.
const NOW = slotInstant("2026-11-29", 8 * 60);
const MON = "2026-11-30";
const iso = (date: string, minutes: number) => new Date(slotInstant(date, minutes)).toISOString();

function service(id: string, name: string, minutes: number, price: number, extra: Row = {}): Row {
  return {
    id,
    tenant_id: TENANT,
    name,
    short_name: null,
    price,
    website_price: null,
    status: "active",
    is_visible: true,
    is_archived: false,
    product_type: "service",
    duration_minutes: minutes,
    booking_enabled: true,
    ...extra,
  };
}

function tables(over: { booking?: unknown; bookings?: Row[]; staff?: Row[] } = {}): Record<string, Row[]> {
  return {
    tenants: [
      {
        id: TENANT,
        status: "active",
        is_prospect: false,
        restrictions: null,
        store_config_v2: { commerce: { booking: "booking" in over ? over.booking : { hours: HOURS, step_minutes: 30 } } },
      },
    ],
    products: [
      service(CUT, "قص شعر", 60, 25000),
      service(NAILS, "أظافر", 45, 15000),
      { ...service(BAG, "جنطة", 0, 30000), product_type: "physical", booking_enabled: false, duration_minutes: null },
    ],
    booking_staff: over.staff ?? [],
    bookings: over.bookings ?? [],
  };
}

function install(t: Record<string, Row[]>, rpc: FakeSupabaseOptions["rpc"] = {}) {
  const fake = createFakeSupabase(t, { rpc });
  vi.mocked(createSupabaseServiceClient).mockReturnValue(fake.client);
  return fake;
}

const body = (over: Row = {}) => ({
  tenant_id: TENANT,
  service_ids: [CUT, NAILS],
  staff: "any",
  date: MON,
  start: 10 * 60,
  customer_name: "زينب علي",
  phone: "0770 123 4567",
  idempotency_key: "key-12345678",
  ...over,
});

const bookedRow = () => ({ data: { id: BOOKED, staff_id: null, replayed: false }, error: null });

beforeEach(() => vi.clearAllMocks());

describe("submitBooking", () => {
  it("books 60 + 45 minutes at the catalogue's prices", async () => {
    const fake = install(tables(), { book_slot: bookedRow });
    // A price sent by the client is not part of the body at all.
    const res = await submitBooking({ ...body(), total: 1 }, NOW);
    expect(res).toMatchObject({ success: true, booking: { id: BOOKED, date: MON, start: 600, minutes: 105, total: 40000 } });
    const call = fake.rpcCalls.find((c) => c.fn === "book_slot");
    expect(call?.args._tenant_id).toBe(TENANT);
    expect(call?.args._staff_ids).toEqual([]);
    expect(call?.args._starts_at).toBe(iso(MON, 600));
    expect(call?.args._ends_at).toBe(iso(MON, 705));
    expect(call?.args._booking).toMatchObject({ phone: "07701234567", total: 40000, idempotency_key: "key-12345678" });
  });

  it("answers a time that is already booked with the next free times, without writing", async () => {
    const fake = install(
      tables({ bookings: [{ tenant_id: TENANT, staff_id: null, status: "booked", starts_at: iso(MON, 600), ends_at: iso(MON, 17 * 60) }] }),
      { book_slot: bookedRow },
    );
    const res = await submitBooking(body({ service_ids: [CUT] }), NOW);
    expect(res).toMatchObject({ success: false, taken: true });
    if (res.success) throw new Error("booked");
    expect(res.next?.[0]).toEqual({ date: MON, start: 17 * 60 });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("loses a race the database decided (exclusion guard) as a taken time", async () => {
    install(tables(), { book_slot: () => ({ data: null, error: { message: "conflict", code: "23P01" } }) });
    const res = await submitBooking(body(), NOW);
    expect(res).toMatchObject({ success: false, taken: true });
  });

  it("hands the database every staff member who can take the time, in order", async () => {
    const fake = install(
      tables({
        staff: [
          { id: ZAHRAA, tenant_id: TENANT, name: "زهراء", service_ids: [CUT, NAILS], hours: null, active: true },
          { id: AYA, tenant_id: TENANT, name: "آية", service_ids: [], hours: null, active: true },
        ],
      }),
      { book_slot: () => ({ data: { id: BOOKED, staff_id: AYA, replayed: false }, error: null }) },
    );
    const res = await submitBooking(body(), NOW);
    expect(fake.rpcCalls[0]?.args._staff_ids).toEqual([ZAHRAA, AYA]);
    expect(res).toMatchObject({ success: true, booking: { staff_name: "آية" } });
  });

  it("answers a retry with the booking it already made", async () => {
    const fake = install(
      tables({
        bookings: [
          {
            id: BOOKED,
            tenant_id: TENANT,
            staff_id: null,
            status: "booked",
            starts_at: iso(MON, 600),
            ends_at: iso(MON, 705),
            items: [{ product_id: CUT, name: "قص شعر", minutes: 60, price: 25000 }],
            total: 25000,
            idempotency_key: "key-12345678",
          },
        ],
      }),
    );
    const res = await submitBooking(body(), NOW);
    expect(res).toMatchObject({ success: true, booking: { id: BOOKED, date: MON, start: 600, minutes: 105, replayed: true } });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("refuses a bad phone, a product that is not a bookable service, and a store with no hours", async () => {
    install(tables(), { book_slot: bookedRow });
    expect(await submitBooking(body({ phone: "12345" }), NOW)).toMatchObject({ success: false });
    expect(await submitBooking(body({ service_ids: [BAG] }), NOW)).toMatchObject({ success: false });
    install(tables({ booking: undefined }), { book_slot: bookedRow });
    expect(await submitBooking(body(), NOW)).toMatchObject({ success: false, error: "المحل ما ياخذ حجوزات هسه." });
  });

  it("never books Friday or inside the minimum notice", async () => {
    const fake = install(tables(), { book_slot: bookedRow });
    expect(await submitBooking(body({ date: "2026-12-04" }), NOW)).toMatchObject({ success: false, taken: true });
    // 08:30 on Sunday is before opening and inside the hour's notice.
    expect(await submitBooking(body({ date: "2026-11-29", start: 8 * 60 + 30 }), NOW)).toMatchObject({ success: false, taken: true });
    expect(fake.rpcCalls).toHaveLength(0);
  });

  it("is rate limited like an order", async () => {
    install(tables(), { book_slot: bookedRow });
    vi.mocked(checkoutRateLimited).mockResolvedValueOnce(60);
    expect(await submitBooking(body(), NOW)).toMatchObject({ success: false, retryAfterSeconds: 60 });
  });
});

describe("readAvailability", () => {
  it("shares times and staff ids, never a shopper's name or phone", async () => {
    install(
      tables({
        bookings: [
          {
            tenant_id: TENANT,
            staff_id: null,
            status: "booked",
            starts_at: iso(MON, 600),
            ends_at: iso(MON, 660),
            customer_name: "زينب",
            phone: "07701234567",
          },
          { tenant_id: TENANT, staff_id: null, status: "cancelled", starts_at: iso(MON, 700), ends_at: iso(MON, 760) },
        ],
      }),
    );
    const a = await readAvailability(TENANT, NOW);
    expect(a?.busy).toEqual([{ staff_id: null, start: slotInstant(MON, 600), end: slotInstant(MON, 660) }]);
    expect(JSON.stringify(a)).not.toContain("0770");
  });
});
