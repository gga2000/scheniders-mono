"use client";

// =====================================================================
// booking-store — what the shopper is booking, shared by the sections
// =====================================================================
// The service picker, staff picker, time grid, hero chip and booking bar
// are separate sections; this one store joins them. It also holds the
// store's free-time inputs (staff and booked intervals), read once from
// /api/booking after mount: pages are cached, a calendar must not be.
// Nothing is persisted: a booking is made in one visit, and a stale
// calendar from an earlier visit would offer times that are gone.
// =====================================================================

import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { candidateStaff, type BookingSettings, type BookingStaff, type BusyInterval, type SlotQuery } from "@scheniders/shared";
import { slotQuery, type BookingService } from "./booking-services";

export type AvailabilityStatus = "idle" | "loading" | "ready" | "error";

interface BookingState {
  tenantId: string | null;
  status: AvailabilityStatus;
  staff: BookingStaff[];
  busy: BusyInterval[];
  /** Server clock minus this device's clock, so "now" is the shop's now. */
  clockSkew: number;
  serviceIds: string[];
  /** "any" or a staff id. */
  choice: string;
  date: string | null;
  start: number | null;
  /** Bumped to ask the time grid to scroll into view. */
  focusTick: number;
  toggleService: (id: string) => void;
  selectService: (id: string) => void;
  setChoice: (choice: string) => void;
  setDate: (date: string) => void;
  setStart: (start: number | null) => void;
  pick: (date: string, start: number) => void;
  focusTimes: () => void;
  load: (tenantId: string, force?: boolean) => Promise<void>;
  clearPick: () => void;
}

interface AvailabilityAnswer {
  now: number;
  staff: BookingStaff[];
  busy: BusyInterval[];
}

function readAnswer(data: unknown): AvailabilityAnswer | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  if (typeof d.now !== "number" || !Array.isArray(d.staff) || !Array.isArray(d.busy)) return null;
  const staff = d.staff.filter(
    (s): s is BookingStaff =>
      typeof s === "object" && s !== null && typeof (s as BookingStaff).id === "string" && typeof (s as BookingStaff).name === "string" && Array.isArray((s as BookingStaff).service_ids),
  );
  const busy = d.busy.filter(
    (b): b is BusyInterval =>
      typeof b === "object" && b !== null && typeof (b as BusyInterval).start === "number" && typeof (b as BusyInterval).end === "number",
  );
  return { now: d.now, staff, busy };
}

export const useBooking = create<BookingState>()((set, get) => ({
  tenantId: null,
  status: "idle",
  staff: [],
  busy: [],
  clockSkew: 0,
  serviceIds: [],
  choice: "any",
  date: null,
  start: null,
  focusTick: 0,
  toggleService: (id) =>
    set((s) => {
      const serviceIds = s.serviceIds.includes(id) ? s.serviceIds.filter((x) => x !== id) : [...s.serviceIds, id];
      // Someone who does not do every chosen service is no longer a choice.
      const keep = s.choice === "any" || candidateStaff(s.staff, serviceIds, s.choice).length > 0;
      return { serviceIds, choice: keep ? s.choice : "any" };
    }),
  selectService: (id) => set((s) => (s.serviceIds.includes(id) ? s : { serviceIds: [...s.serviceIds, id] })),
  setChoice: (choice) => set({ choice }),
  setDate: (date) => set((s) => (s.date === date ? s : { date, start: null })),
  setStart: (start) => set({ start }),
  pick: (date, start) => set({ date, start }),
  focusTimes: () => set((s) => ({ focusTick: s.focusTick + 1 })),
  clearPick: () => set({ start: null }),
  load: async (tenantId, force = false) => {
    const s = get();
    if (!force && s.tenantId === tenantId && (s.status === "loading" || s.status === "ready")) return;
    set({ tenantId, status: s.status === "ready" ? "ready" : "loading" });
    try {
      const res = await fetch(`/api/booking?tenant_id=${encodeURIComponent(tenantId)}`, { cache: "no-store" });
      const answer = res.ok ? readAnswer(await res.json()) : null;
      if (!answer) {
        set({ status: "error" });
        return;
      }
      set({ status: "ready", staff: answer.staff, busy: answer.busy, clockSkew: answer.now - Date.now() });
    } catch (error: unknown) {
      console.warn("[booking] availability did not load", error);
      set({ status: "error" });
    }
  },
}));

/** Load the store's free-time inputs once the page is on screen. */
export function useBookingAvailability(tenantId: string): void {
  const load = useBooking((s) => s.load);
  useEffect(() => {
    void load(tenantId);
  }, [load, tenantId]);
}

/** The shop's clock, read when called. */
export function bookingNow(): number {
  return Date.now() + useBooking.getState().clockSkew;
}

/** "Now" that moves on every minute, so a time that passes stops showing. */
function useMinute(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return tick;
}

/**
 * The free-time question as it stands: the chosen services (or the shortest
 * one before any is chosen), the staff choice and the calendar. Null until
 * the calendar has loaded, so nothing shows a time it has not checked.
 */
export function useSlotQuery(services: BookingService[], settings: BookingSettings | null): SlotQuery | null {
  const status = useBooking((s) => s.status);
  const staff = useBooking((s) => s.staff);
  const busy = useBooking((s) => s.busy);
  const serviceIds = useBooking((s) => s.serviceIds);
  const choice = useBooking((s) => s.choice);
  const minute = useMinute();
  return useMemo(() => {
    if (!settings || status !== "ready" || services.length === 0) return null;
    // The choice may name someone who left since the page loaded.
    const who = choice === "any" || staff.some((s) => s.id === choice) ? choice : "any";
    return slotQuery({ settings, services, serviceIds, staff, busy, choice: who, nowMs: bookingNow() });
    // `minute` is the clock tick: it re-runs this as time passes.
  }, [settings, status, services, serviceIds, staff, busy, choice, minute]);
}
