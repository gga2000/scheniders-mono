// =====================================================================
// booking-services — the store's bookable services, as the sections draw them
// =====================================================================
// A service is a product with product_type 'service', booking switched on
// and a length in minutes (isBookableService). Server-safe: sections build
// the list on the server and hand it to their client halves.
// =====================================================================

import {
  isBookableService,
  type BookingSettings,
  type BookingStaff,
  type BusyInterval,
  type SlotQuery,
  type StoreConfigV2,
  bookingSettings,
} from "@scheniders/shared";
import type { Product } from "../types";
import { cardName } from "./product-name";

export interface BookingService {
  id: string;
  name: string;
  line: string | null;
  minutes: number;
  price: number;
  image: string | null;
  href: string;
}

export function bookingServices(products: Product[]): BookingService[] {
  return products
    .filter((p) => !p.is_archived && p.is_visible !== false && isBookableService(p))
    .map((p) => ({
      id: p.id,
      name: cardName(p),
      line: p.short_description?.trim() || null,
      minutes: p.duration_minutes ?? 0,
      price: Math.max(0, Math.round(p.price)),
      image: p.image_url ?? p.images?.[0] ?? null,
      href: `/products/${p.slug ?? p.id}`,
    }));
}

/** The store's booking rules, or null when it has no open day yet. */
export function storeBookingSettings(tenant: { store_config_v2?: unknown }): BookingSettings | null {
  const cfg = tenant.store_config_v2 as StoreConfigV2 | null | undefined;
  return bookingSettings(cfg?.commerce?.booking);
}

/** Minutes of the chosen services; the shortest service when none is chosen. */
export function bookingMinutes(services: BookingService[], serviceIds: string[]): { minutes: number; chosen: boolean } {
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  if (chosen.length > 0) return { minutes: chosen.reduce((n, s) => n + s.minutes, 0), chosen: true };
  const shortest = services.reduce<number | null>((m, s) => (m === null || s.minutes < m ? s.minutes : m), null);
  return { minutes: shortest ?? 30, chosen: false };
}

/** The shortest service: what the hero chip books when nothing is chosen. */
export function shortestService(services: BookingService[]): BookingService | null {
  return services.reduce<BookingService | null>((m, s) => (m === null || s.minutes < m.minutes ? s : m), null);
}

export function slotQuery(input: {
  settings: BookingSettings;
  services: BookingService[];
  serviceIds: string[];
  staff: BookingStaff[];
  busy: BusyInterval[];
  choice: string;
  nowMs: number;
}): SlotQuery {
  const chosen = input.serviceIds.filter((id) => input.services.some((s) => s.id === id));
  const shortest = shortestService(input.services);
  const basis = chosen.length > 0 ? chosen : shortest ? [shortest.id] : [];
  return {
    settings: input.settings,
    staff: input.staff,
    serviceIds: basis,
    minutes: bookingMinutes(input.services, chosen).minutes,
    choice: input.choice,
    busy: input.busy,
    nowMs: input.nowMs,
  };
}
