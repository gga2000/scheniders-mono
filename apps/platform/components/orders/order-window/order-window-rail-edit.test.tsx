import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OrderWindowRailEdit } from "./order-window-rail-edit";

// A store without the Prime link: the Prime area picker stays out.
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: false, branchName: null, checked: true }) }));

// jsdom has no scrolling; the folded fields scroll into view when they open.
beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(cleanup);

// 12:00 Baghdad on 7 Sep 2026: still 7 Sep on the local calendar of any
// runner between UTC-9 and UTC+14, which is what the date picker draws.
const NOW = new Date("2026-09-07T09:00:00.000Z");

const baseOrder = {
    id: "o1",
    order_id: "7309",
    customer_name: "علي واثق",
    phone: "07727838391",
    city: "بغداد",
    address_details: "حي العامل",
    created_at: "2026-09-07T05:46:00.000Z",
    scheduled_date: null,
    delivery_slot: null,
    status: "confirmed",
    items: [],
} as unknown as Order;

function Rail({ m }: { m: Partial<OrderDetailsView> }) {
    const { t } = useLanguage();
    return <OrderWindowRailEdit m={{ ...m, t } as OrderDetailsView} />;
}

// The computer's window and the phone's sheet edit with the same fields.
describe.each([["computer", false], ["phone", true]])("editing an order on a %s", (_, isMobile) => {
    const renderRail = (overrides: Partial<Order> = {}, view: Partial<OrderDetailsView> = {}) => {
        const updateFormData = vi.fn();
        render(
            <LanguageProvider>
                <Rail m={{ order: { ...baseOrder, ...overrides }, formData: {}, updateFormData, orderDateError: null, isMobile, ...view }} />
            </LanguageProvider>,
        );
        return updateFormData;
    };
    const openMore = () => fireEvent.click(document.querySelector("[data-order-window-more]") as HTMLElement);
    /** Opens the order date's calendar, which shows September (أيلول in Iraqi Arabic). */
    const openOrderDate = () => {
        const trigger = screen.getAllByRole("button").find((b) => /أيلول/.test(b.textContent || "")) as HTMLElement;
        fireEvent.click(trigger);
        return { trigger, calendar: screen.getByRole("dialog") };
    };
    const day = (calendar: HTMLElement, name: string) => within(calendar).getByRole("button", { name }) as HTMLButtonElement;

    describe("the day it goes out", () => {
        beforeEach(() => {
            vi.useFakeTimers({ shouldAdvanceTime: true });
            vi.setSystemTime(NOW);
        });
        afterEach(() => vi.useRealTimers());

        it("writes the schedule, not the order date, when postponing to tomorrow", () => {
            const update = renderRail();
            fireEvent.click(screen.getByRole("button", { name: "باجر" }));
            expect(update).toHaveBeenCalledWith("scheduled_date", "2026-09-08");
            expect(update).not.toHaveBeenCalledWith("created_at", expect.anything());
        });

        it("postpones by three Baghdad days", () => {
            const update = renderRail();
            fireEvent.click(screen.getByRole("button", { name: "بعد 3 أيام" }));
            expect(update).toHaveBeenCalledWith("scheduled_date", "2026-09-10");
        });

        it("takes an order off the schedule", () => {
            const update = renderRail({ scheduled_date: "2026-09-09" });
            fireEvent.click(screen.getByRole("button", { name: /إزالة/ }));
            expect(update).toHaveBeenCalledWith("scheduled_date", null);
        });

        // Dating an order into the future hid it from the day's work.
        it("will not offer a future day for the order date", () => {
            renderRail();
            openMore();
            const { calendar } = openOrderDate();
            expect(day(calendar, "7").disabled).toBe(false);
            expect(day(calendar, "8").disabled).toBe(true);
        });

        // The bound is read at interaction time, so a form left open does not clamp against a stale clock.
        it("keeps the future cut-off current while the form stays open", () => {
            renderRail();
            openMore();
            const { trigger, calendar } = openOrderDate();
            expect(day(calendar, "8").disabled).toBe(true);
            fireEvent.keyDown(calendar, { key: "Escape" });

            vi.setSystemTime(new Date("2026-09-08T09:00:00.000Z"));
            fireEvent.click(trigger);
            const later = screen.getByRole("dialog");
            expect(day(later, "8").disabled).toBe(false);
            expect(day(later, "9").disabled).toBe(true);
        });

        it("opens the folded fields to show a refused order date, in place of the hint", () => {
            renderRail({}, { orderDateError: "لا يمكن أن يكون تاريخ الطلب في المستقبل." });
            expect(screen.getByRole("alert").textContent).toContain("لا يمكن أن يكون تاريخ الطلب في المستقبل");
        });
    });

    describe("the WhatsApp line", () => {
        // `whatsapp_contact_slot: null` = read from a source that has the column
        // and nothing is designated; leaving the key out = the value is unknown.
        const known = { whatsapp_contact_slot: null } as Partial<Order>;
        const withSecondary = { ...known, secondary_phone: "07811262261" };

        it("swaps both numbers and carries the designation with the number", () => {
            const update = renderRail({ ...withSecondary, whatsapp_contact_slot: "secondary" });
            fireEvent.click(screen.getByTitle("تبديل الرقم الأساسي والثانوي"));
            expect(update).toHaveBeenCalledWith("phone", "07811262261");
            expect(update).toHaveBeenCalledWith("secondary_phone", "07727838391");
            // The customer's chosen line became the primary, so the slot must follow it.
            expect(update).toHaveBeenCalledWith("whatsapp_contact_slot", "primary");
        });

        it("cannot swap when there is no secondary number to promote", () => {
            renderRail(known);
            expect(screen.getByTitle("تبديل الرقم الأساسي والثانوي").hasAttribute("disabled")).toBe(true);
        });

        it("designates a number, and takes it back on a second press", () => {
            const update = renderRail(withSecondary);
            const toggles = screen.getAllByTitle("خلّيه رقم واتساب المعتمد");
            expect(toggles).toHaveLength(2);
            fireEvent.click(toggles[0]);
            expect(update).toHaveBeenCalledWith("whatsapp_contact_slot", "primary");

            cleanup();
            const again = renderRail({ ...withSecondary, whatsapp_contact_slot: "primary" });
            fireEvent.click(screen.getByTitle("إلغاء تحديده كرقم واتساب"));
            expect(again).toHaveBeenCalledWith("whatsapp_contact_slot", null);
        });

        it("cannot designate a number that is not there", () => {
            renderRail(known);
            expect(screen.getByTitle("دخّل الرقم أول").hasAttribute("disabled")).toBe(true);
        });

        it("hides every designation control when the row does not carry the slot", () => {
            // Acting here could swap or clear a designation the form cannot see.
            renderRail({ secondary_phone: "07811262261" });
            expect(screen.queryByTitle("تبديل الرقم الأساسي والثانوي")).toBeNull();
            expect(screen.queryByTitle("خلّيه رقم واتساب المعتمد")).toBeNull();
        });
    });

    it("keeps the order's own source selected", () => {
        renderRail({ source: "storefront" });
        const choices = within(document.querySelector("[data-source-choices]") as HTMLElement);
        expect(choices.getByRole("button", { name: "المتجر" }).getAttribute("aria-pressed")).toBe("true");
    });
});

describe("choosing the governorate on a phone", () => {
    it("opens the phone's own list and fills the code with the name", () => {
        const updateFormData = vi.fn();
        render(
            <LanguageProvider>
                <Rail m={{ order: baseOrder, formData: {}, updateFormData, orderDateError: null, isMobile: true }} />
            </LanguageProvider>,
        );
        const select = screen.getByRole("combobox", { name: "المحافظة" }) as HTMLSelectElement;
        expect(select.value).toBe("بغداد");
        fireEvent.change(select, { target: { value: "البصرة" } });
        expect(updateFormData).toHaveBeenCalledWith("city", "البصرة");
        expect(updateFormData).toHaveBeenCalledWith("governorate_code", "BAS");
    });
});
