"use client";

// =====================================================================
// Bookings (T10): the merchant's side of a Booking store
// =====================================================================
// The appointments by day, the people who can be booked, walk-ins added
// from the dashboard, and done / no-show / cancel / move. RLS keeps every
// read and write to the caller's store (members read, orders.create adds,
// orders.edit changes). The no-double-booking guard is the table's own
// exclusion constraint: a clash comes back as 23P01 and is shown as taken.
// =====================================================================

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
    baghdadMidnight,
    bookingSettings,
    isBookableService,
    parseStaffRow,
    type BookingItem,
    type BookingSettings,
    type BookingStaff,
    type StoreBookingConfig,
    type WeekHours,
} from "@scheniders/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { useBusinessTypes } from "@/hooks/use-tenant";

export const BOOKING_STATUSES = ["booked", "done", "cancelled", "no_show"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const itemSchema = z.object({
    product_id: z.string(),
    name: z.string(),
    minutes: z.number(),
    price: z.number(),
});

const bookingRowSchema = z.object({
    id: z.string(),
    staff_id: z.string().nullable(),
    customer_name: z.string(),
    phone: z.string(),
    starts_at: z.string(),
    ends_at: z.string(),
    status: z.enum(BOOKING_STATUSES),
    items: z.array(itemSchema).catch([]),
    total: z.number(),
    notes: z.string().nullable(),
    created_via: z.enum(["storefront", "dashboard"]),
});
export type BookingRow = z.infer<typeof bookingRowSchema>;

const staffRowSchema = z.object({
    id: z.string(),
    name: z.string(),
    service_ids: z.array(z.string()).nullable(),
    hours: z.unknown(),
    active: z.boolean(),
    display_order: z.number(),
});

/** A person who can be booked, as the dashboard edits them. */
export interface StaffMember extends BookingStaff {
    active: boolean;
    display_order: number;
}

/** A service the store books: a product with booking on and its minutes. */
export interface BookableService {
    id: string;
    name: string;
    minutes: number;
    price: number;
}

const keys = {
    all: (tenantId: string | null) => ["bookings", tenantId] as const,
    range: (tenantId: string | null, from: string, days: number) => ["bookings", tenantId, "range", from, days] as const,
    staff: (tenantId: string | null) => ["bookings", tenantId, "staff"] as const,
    services: (tenantId: string | null) => ["bookings", tenantId, "services"] as const,
    settings: (tenantId: string | null) => ["bookings", tenantId, "settings"] as const,
};

/** Postgres refused an overlapping booked row (bookings_no_overlap). */
export function isTakenError(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && (error as { code: unknown }).code === "23P01";
}

/** The bookings from Baghdad midnight of `from` for `days` days, earliest first. */
export function useBookings(from: string, days: number) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.range(tenantId, from, days),
        enabled: !!tenantId,
        queryFn: async (): Promise<BookingRow[]> => {
            const start = baghdadMidnight(from);
            const end = start + days * 86_400_000;
            const { data, error } = await supabase
                .from("bookings")
                .select("id, staff_id, customer_name, phone, starts_at, ends_at, status, items, total, notes, created_via")
                .eq("tenant_id", tenantId)
                .gte("starts_at", new Date(start).toISOString())
                .lt("starts_at", new Date(end).toISOString())
                .order("starts_at", { ascending: true });
            if (error) throw error;
            return z.array(bookingRowSchema).parse(data ?? []);
        },
    });
}

/** Everyone who can be booked, active or not, in the store's order. */
export function useBookingStaff() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.staff(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<StaffMember[]> => {
            const { data, error } = await supabase
                .from("booking_staff")
                .select("id, name, service_ids, hours, active, display_order")
                .eq("tenant_id", tenantId)
                .order("display_order", { ascending: true })
                .order("created_at", { ascending: true });
            if (error) throw error;
            return z
                .array(staffRowSchema)
                .parse(data ?? [])
                .map((row) => ({ ...parseStaffRow(row), active: row.active, display_order: row.display_order }));
        },
    });
}

/** The store's bookable services (live, booking on, with minutes). */
export function useBookableServices() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.services(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<BookableService[]> => {
            const { data, error } = await supabase
                .from("products")
                .select("id, name, price, product_type, booking_enabled, duration_minutes")
                .eq("tenant_id", tenantId)
                .eq("product_type", "service")
                .eq("status", "active")
                .order("display_order", { ascending: true });
            if (error) throw error;
            const rows = z
                .array(
                    z.object({
                        id: z.string(),
                        name: z.string(),
                        price: z.number().nullable(),
                        product_type: z.string().nullable(),
                        booking_enabled: z.boolean().nullable(),
                        duration_minutes: z.number().nullable(),
                    }),
                )
                .parse(data ?? []);
            return rows
                .filter(isBookableService)
                .map((r) => ({ id: r.id, name: r.name, minutes: r.duration_minutes ?? 0, price: r.price ?? 0 }));
        },
    });
}

const bookingConfigSchema = z
    .object({ booking: z.custom<StoreBookingConfig>((v) => typeof v === "object" && v !== null).nullable() })
    .nullable();

/** The published booking rules (hours, step, buffer), or null while no day is open. */
export function useBookingSettings() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.settings(tenantId),
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<BookingSettings | null> => {
            const { data, error } = await supabase
                .from("tenants")
                .select("booking:store_config_v2->commerce->booking")
                .eq("id", tenantId)
                .maybeSingle();
            if (error) throw error;
            return bookingSettings(bookingConfigSchema.parse(data)?.booking);
        },
    });
}

/**
 * Whether the store takes bookings, for the sidebar: it said so at signup,
 * or its published store has opening hours.
 */
export function useIsBookingStore(): boolean {
    const types = useBusinessTypes();
    const settings = useBookingSettings();
    return types.includes("booking") || (settings.data ?? null) !== null;
}

function useInvalidate() {
    const qc = useQueryClient();
    const { tenantId } = useAuth();
    return () => qc.invalidateQueries({ queryKey: keys.all(tenantId) });
}

export function useSetBookingStatus() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async ({ id, status }: { id: string; status: BookingStatus }) => {
            const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

export interface MoveInput {
    id: string;
    startsAt: number;
    minutes: number;
    staffId: string | null;
}

export function useMoveBooking() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async ({ id, startsAt, minutes, staffId }: MoveInput) => {
            const { error } = await supabase
                .from("bookings")
                .update({
                    starts_at: new Date(startsAt).toISOString(),
                    ends_at: new Date(startsAt + minutes * 60_000).toISOString(),
                    staff_id: staffId,
                })
                .eq("id", id);
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

export interface WalkInInput {
    customerName: string;
    /** Canonical 07XXXXXXXXX. */
    phone: string;
    startsAt: number;
    items: BookingItem[];
    staffId: string | null;
    notes: string;
}

export function useAddBooking() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (input: WalkInInput) => {
            if (!tenantId) throw new Error("no store");
            const minutes = input.items.reduce((sum, i) => sum + i.minutes, 0);
            const { error } = await supabase.from("bookings").insert({
                tenant_id: tenantId,
                staff_id: input.staffId,
                customer_name: input.customerName.trim(),
                phone: input.phone,
                starts_at: new Date(input.startsAt).toISOString(),
                ends_at: new Date(input.startsAt + minutes * 60_000).toISOString(),
                items: input.items,
                total: input.items.reduce((sum, i) => sum + i.price, 0),
                notes: input.notes.trim() || null,
                created_via: "dashboard",
                // No reminder is sent yet (T10b), so none is promised.
                reminder_opt_in: false,
            });
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}

export interface StaffInput {
    id: string | null;
    name: string;
    service_ids: string[];
    hours: WeekHours | null;
    active: boolean;
}

export function useSaveStaff() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async ({ input, order }: { input: StaffInput; order: number }) => {
            if (!tenantId) throw new Error("no store");
            const row = { name: input.name.trim(), service_ids: input.service_ids, hours: input.hours, active: input.active };
            const { error } = input.id
                ? await supabase.from("booking_staff").update(row).eq("id", input.id)
                : await supabase.from("booking_staff").insert({ ...row, tenant_id: tenantId, display_order: order });
            if (error) throw error;
        },
        onSettled: invalidate,
    });
}
