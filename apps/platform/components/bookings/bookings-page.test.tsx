/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { baghdadDate, slotInstant } from "@scheniders/shared";

const state = vi.hoisted(() => ({
    can: true,
    setStatus: vi.fn(async () => {}),
    rows: [] as unknown[],
    settings: null as unknown,
    services: [] as unknown[],
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "en" }),
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => <a href={href} className={className}>{children}</a> }));
vi.mock("@/hooks/use-bookings", () => ({
    isTakenError: () => false,
    useBookings: () => ({ data: state.rows, isPending: false, isError: false }),
    useBookingStaff: () => ({ data: [{ id: "s1", name: "Zainab", service_ids: [], active: true, display_order: 1 }] }),
    useBookableServices: () => ({ data: state.services, isSuccess: true }),
    useBookingSettings: () => ({ data: state.settings, isSuccess: true }),
    useSetBookingStatus: () => ({ mutateAsync: state.setStatus }),
    useSaveStaff: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useAddBooking: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useMoveBooking: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { BookingsPage } from "./bookings-page";

const today = baghdadDate(Date.now());
const start = slotInstant(today, 23 * 60 + 30);
const row = {
    id: "b1",
    staff_id: "s1",
    customer_name: "Noor",
    phone: "07701234567",
    starts_at: new Date(start).toISOString(),
    ends_at: new Date(start + 30 * 60_000).toISOString(),
    status: "booked",
    items: [{ product_id: "p1", name: "Haircut", minutes: 30, price: 15000 }],
    total: 15000,
    notes: null,
    created_via: "storefront",
};

afterEach(() => {
    cleanup();
    state.setStatus.mockClear();
});

describe("BookingsPage", () => {
    it("lists the day's bookings with who, what and the phone, and marks one done", async () => {
        state.rows = [row];
        state.services = [{ id: "p1", name: "Haircut", minutes: 30, price: 15000 }];
        state.settings = { hours: {} };
        const { getAllByTestId, getByText, getByTestId } = render(<BookingsPage />);
        expect(getAllByTestId("booking-row")).toHaveLength(1);
        expect(getByText("Noor")).toBeTruthy();
        expect(getByText("0770 123 4567")).toBeTruthy();
        expect(getByText("Haircut")).toBeTruthy();
        expect(getByTestId("booking-row").textContent).toContain("Zainab");
        fireEvent.click(getByTestId("booking-done"));
        expect(state.setStatus).toHaveBeenCalledWith({ id: "b1", status: "done" });
    });

    it("says what is missing before the store can take bookings", () => {
        state.rows = [];
        state.services = [];
        state.settings = null;
        const { getByTestId } = render(<BookingsPage />);
        expect(getByTestId("bookings-setup").textContent).toContain("bookings.notLive");
        expect(getByTestId("bookings-setup").textContent).toContain("bookings.noServices");
        expect(getByTestId("bookings-setup").querySelector("a")?.getAttribute("href")).toBe("/store/edit?screen=booking");
    });

    it("shows no change buttons to someone who may not edit orders", () => {
        state.rows = [row];
        state.can = false;
        const { queryByTestId } = render(<BookingsPage />);
        expect(queryByTestId("booking-done")).toBeNull();
        expect(queryByTestId("bookings-add")).toBeNull();
        state.can = true;
    });
});
