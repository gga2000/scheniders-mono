// =====================================================================
// Bookings: the storefront's server half (T10)
// =====================================================================
// Two calls behind /api/booking:
//   - readAvailability: what the storefront needs to draw free times after
//     mount (pages are cached): the store's active staff and the booked
//     intervals ahead. Times and staff ids only: never a name or a phone.
//   - submitBooking: one booking from the confirm sheet. Everything is
//     re-derived here (services, minutes, prices, staff, hours, notice,
//     buffer) with the same pure rules the storefront drew with
//     (@scheniders/shared booking.ts). The database then re-checks the
//     clash under a per-store lock and inserts (book_slot), so two shoppers
//     tapping the same time at once cannot both get it. The one who loses
//     is answered with the next free times, not an error page.
//
// Server-only: it uses the service role.
// =====================================================================

import { headers } from "next/headers";
import { z } from "zod";
import {
  baghdadDate,
  baghdadMinutes,
  bookingSettings,
  freeTimesFrom,
  isBookableService,
  normalizeIraqiMobile,
  parseStaffRow,
  slotInstant,
  takersFor,
  type BookingItem,
  type BookingSettings,
  type BookingStaff,
  type BusyInterval,
  type SlotQuery,
  type StoreConfigV2,
} from "@scheniders/shared";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { tenantOrderBlock, type TenantOrderGateRow } from "@/lib/tenant-order-gate";
import { isTransientDbError } from "@/lib/transient-db-error";
import { checkoutIsBot } from "@/lib/checkout-bot-check";
import { checkoutRateLimited } from "@/lib/checkout-rate-limit";

const DAY_MS = 86_400_000;

export const bookingBodySchema = z.object({
  tenant_id: z.string().uuid(),
  service_ids: z.array(z.string().uuid()).min(1).max(8),
  /** A staff id, or "any" for the first free one. */
  staff: z.union([z.literal("any"), z.string().uuid()]),
  /** Baghdad day and minutes after midnight. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.int().min(0).max(24 * 60 - 1),
  customer_name: z.string().trim().min(2).max(200),
  phone: z.string().trim().min(1).max(32),
  reminder: z.boolean().default(true),
  notes: z.string().trim().max(500).optional(),
  idempotency_key: z.string().min(8).max(100).optional(),
});
export type BookingBody = z.infer<typeof bookingBodySchema>;

export interface FreeTime {
  date: string;
  start: number;
}

export type BookingResult =
  | {
      success: true;
      booking: {
        id: string;
        date: string;
        start: number;
        minutes: number;
        staff_name: string | null;
        items: BookingItem[];
        total: number;
        replayed: boolean;
      };
    }
  | {
      success: false;
      error: string;
      /** The time went while the shopper filled the form: offer these. */
      taken?: boolean;
      next?: FreeTime[];
      retryAfterSeconds?: number;
      retryable?: boolean;
    };

export interface Availability {
  now: number;
  staff: BookingStaff[];
  busy: BusyInterval[];
}

type Service = ReturnType<typeof createSupabaseServiceClient>;

type TenantRow = TenantOrderGateRow & { id: string; store_config_v2: StoreConfigV2 | null };

const UNAVAILABLE = "المحل ما ياخذ حجوزات هسه.";
const TAKEN = "هذا الوكت انحجز هسه. اختار وكت ثاني.";

async function readTenant(svc: Service, tenantId: string) {
  const { data, error } = await svc
    .from("tenants")
    .select("id, status, is_prospect, restrictions, store_config_v2")
    .eq("id", tenantId)
    .maybeSingle();
  return { tenant: data as unknown as TenantRow | null, error };
}

async function readStaff(svc: Service, tenantId: string) {
  const { data, error } = await svc
    .from("booking_staff")
    .select("id, name, service_ids, hours")
    .eq("tenant_id", tenantId)
    .eq("active", true)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  return { staff: (data ?? []).map(parseStaffRow), error };
}

/** Booked intervals from `fromMs` for `days`, as times and staff ids only. */
async function readBusy(svc: Service, tenantId: string, fromMs: number, days: number) {
  const { data, error } = await svc
    .from("bookings")
    .select("staff_id, starts_at, ends_at")
    .eq("tenant_id", tenantId)
    .eq("status", "booked")
    .lt("starts_at", new Date(fromMs + days * DAY_MS).toISOString())
    .gt("ends_at", new Date(fromMs - DAY_MS).toISOString());
  const busy: BusyInterval[] = (data ?? []).map((b) => ({
    staff_id: b.staff_id,
    start: Date.parse(b.starts_at),
    end: Date.parse(b.ends_at),
  }));
  return { busy, error };
}

/** The store's staff and booked times ahead; empty when it takes no bookings. */
export async function readAvailability(tenantId: string, nowMs: number = Date.now()): Promise<Availability | null> {
  const svc = createSupabaseServiceClient();
  const { tenant, error } = await readTenant(svc, tenantId);
  if (error) throw error;
  if (!tenant) return null;
  const settings = bookingSettings(tenant.store_config_v2?.commerce?.booking);
  if (!settings || tenantOrderBlock(tenant, nowMs)) return { now: nowMs, staff: [], busy: [] };
  const [staff, busy] = await Promise.all([
    readStaff(svc, tenantId),
    readBusy(svc, tenantId, nowMs, settings.horizonDays + 1),
  ]);
  if (staff.error) throw staff.error;
  if (busy.error) throw busy.error;
  return { now: nowMs, staff: staff.staff, busy: busy.busy };
}

function answerReplay(
  row: { id: string; starts_at: string; ends_at: string; staff_id: string | null; items: unknown; total: number },
  staff: BookingStaff[],
): BookingResult {
  const start = Date.parse(row.starts_at);
  const items = Array.isArray(row.items) ? (row.items as BookingItem[]) : [];
  return {
    success: true,
    booking: {
      id: row.id,
      date: baghdadDate(start),
      start: baghdadMinutes(start),
      minutes: Math.round((Date.parse(row.ends_at) - start) / 60_000),
      staff_name: staff.find((s) => s.id === row.staff_id)?.name ?? null,
      items,
      total: row.total,
      replayed: true,
    },
  };
}

/**
 * Book one time. Public endpoint: the body is validated in full and every
 * amount and rule is re-derived from the database.
 */
export async function submitBooking(input: unknown, nowMs: number = Date.now()): Promise<BookingResult> {
  const parsed = bookingBodySchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "المعلومات مو صحيحة. راجعها وجرّب مرة ثانية." };
  const body = parsed.data;

  const phone = normalizeIraqiMobile(body.phone);
  if (!phone) return { success: false, error: "رقم الموبايل مو صحيح." };
  const serviceIds = [...new Set(body.service_ids)];

  const svc = createSupabaseServiceClient();
  const { tenant, error: tenantErr } = await readTenant(svc, body.tenant_id);
  if (tenantErr) {
    console.error("[booking] tenant lookup failed:", tenantErr);
    return { success: false, error: UNAVAILABLE, retryable: isTransientDbError(tenantErr) };
  }
  if (!tenant) return { success: false, error: UNAVAILABLE };
  const blocked = tenantOrderBlock(tenant, nowMs);
  if (blocked) return { success: false, error: blocked };
  const settings = bookingSettings(tenant.store_config_v2?.commerce?.booking);
  if (!settings) return { success: false, error: UNAVAILABLE };

  const staffRead = await readStaff(svc, body.tenant_id);
  if (staffRead.error) {
    console.error("[booking] staff read failed:", staffRead.error);
    return { success: false, error: UNAVAILABLE, retryable: isTransientDbError(staffRead.error) };
  }
  const staff = staffRead.staff;

  // A retry of a booking that was made (the answer was lost): that booking.
  if (body.idempotency_key) {
    const { data: existing, error } = await svc
      .from("bookings")
      .select("id, starts_at, ends_at, staff_id, items, total")
      .eq("tenant_id", body.tenant_id)
      .eq("idempotency_key", body.idempotency_key)
      .maybeSingle();
    if (error) {
      console.error("[booking] idempotency lookup failed:", error);
      return { success: false, error: UNAVAILABLE, retryable: isTransientDbError(error) };
    }
    if (existing) return answerReplay(existing, staff);
  }

  // Same guards as an order: no scripted bookings, capped per IP and phone.
  if (await checkoutIsBot(body.tenant_id)) {
    return { success: false, error: "ما كدرنا ندز الحجز. حدّث الصفحة وجرّب مرة ثانية." };
  }
  const retryAfterSeconds = await checkoutRateLimited(await headers(), body.tenant_id, phone);
  if (retryAfterSeconds !== null) {
    return { success: false, error: "اكو حجوزات هواية بوقت قصير. جرّب مرة ثانية بعد شوية.", retryAfterSeconds };
  }

  // The services, from the catalogue: bookable, this store's, its prices.
  const { data: products, error: productsErr } = await svc
    .from("products")
    .select("id, name, short_name, price, website_price, status, is_visible, is_archived, product_type, duration_minutes, booking_enabled")
    .in("id", serviceIds)
    .eq("tenant_id", body.tenant_id);
  if (productsErr || !products) {
    console.error("[booking] services read failed:", productsErr);
    return { success: false, error: UNAVAILABLE, retryable: isTransientDbError(productsErr) };
  }
  const items: BookingItem[] = [];
  for (const id of serviceIds) {
    const p = products.find((x) => x.id === id);
    if (!p || p.status !== "active" || p.is_visible === false || p.is_archived || !isBookableService(p)) {
      return { success: false, error: "وحدة من الخدمات ما بقت متوفرة. حدّث الصفحة." };
    }
    items.push({
      product_id: p.id,
      name: p.short_name?.trim() || p.name,
      minutes: p.duration_minutes ?? 0,
      price: Math.max(0, Math.round(Number(p.website_price ?? p.price) || 0)),
    });
  }
  const minutes = items.reduce((n, i) => n + i.minutes, 0);
  const total = items.reduce((n, i) => n + i.price, 0);

  const busyRead = await readBusy(svc, body.tenant_id, nowMs, settings.horizonDays + 1);
  if (busyRead.error) {
    console.error("[booking] busy read failed:", busyRead.error);
    return { success: false, error: UNAVAILABLE, retryable: isTransientDbError(busyRead.error) };
  }
  const query: SlotQuery = {
    settings,
    staff,
    serviceIds,
    minutes,
    choice: body.staff,
    busy: busyRead.busy,
    nowMs,
  };
  const takers = takersFor(query, body.date, body.start);
  if (takers.length === 0) return taken(query, body.date);

  const startsAt = slotInstant(body.date, body.start);
  const { data: booked, error: bookErr } = await svc.rpc("book_slot", {
    _tenant_id: body.tenant_id,
    _staff_ids: staff.length === 0 ? [] : takers.map((s) => s.id),
    _starts_at: new Date(startsAt).toISOString(),
    _ends_at: new Date(startsAt + minutes * 60_000).toISOString(),
    _buffer_minutes: settings.buffer,
    _booking: {
      customer_name: body.customer_name,
      phone,
      items: items.map((i) => ({ ...i })),
      total,
      notes: body.notes ?? null,
      reminder_opt_in: body.reminder,
      idempotency_key: body.idempotency_key ?? null,
    },
  });
  if (bookErr) {
    // The exclusion guard: another writer took it between our check and insert.
    if (bookErr.code === "23P01") return taken(await refreshed(svc, body.tenant_id, query, nowMs, settings), body.date);
    console.error("[booking] book_slot failed:", bookErr);
    return { success: false, error: "ما كدرنا نثبّت الحجز. جرّب مرة ثانية.", retryable: isTransientDbError(bookErr) };
  }
  const row = booked as { id?: unknown; staff_id?: unknown; replayed?: unknown } | null;
  if (!row || typeof row.id !== "string") {
    return taken(await refreshed(svc, body.tenant_id, query, nowMs, settings), body.date);
  }
  const staffId = typeof row.staff_id === "string" ? row.staff_id : null;
  return {
    success: true,
    booking: {
      id: row.id,
      date: body.date,
      start: body.start,
      minutes,
      staff_name: staff.find((s) => s.id === staffId)?.name ?? null,
      items,
      total,
      replayed: row.replayed === true,
    },
  };
}

/** The calendar as it is now, after someone else took the time. */
async function refreshed(svc: Service, tenantId: string, q: SlotQuery, nowMs: number, settings: BookingSettings): Promise<SlotQuery> {
  const busy = await readBusy(svc, tenantId, nowMs, settings.horizonDays + 1);
  return busy.error ? q : { ...q, busy: busy.busy };
}

function taken(q: SlotQuery, date: string): BookingResult {
  return { success: false, error: TAKEN, taken: true, next: freeTimesFrom(q, date, 6) };
}
