import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { CityPerformance } from "./city-performance";
import { ReturnBreakdown } from "./return-breakdown";
import { OrdersFunnel } from "./summary/orders-funnel";
import { ReportsAlerts } from "./summary/reports-alerts";
import { NO_RETURN_REASON, calculateOrderFunnel, type CityPerformanceMetrics, type ReturnAnalyticsMetrics } from "@/lib/analytics/reports-calculations";
import type { ReportOrder } from "@/lib/analytics/report-order-facts";

// Its fetch-ahead needs the app's router and query client (quiet-link.test.tsx covers that); here only the link matters.
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: React.ComponentProps<"a">) => <a {...props} /> }));

afterEach(cleanup);
// The returns donut sizes itself with a ResizeObserver, which jsdom lacks.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

function inLanguage(language: "en" | "ar", ui: React.ReactElement) {
    localStorage.setItem("schneiders_language", language);
    return render(<LanguageProvider>{ui}</LanguageProvider>);
}

const ordersHref = (status: string) => `/orders?status=${status}&from=2026-10-31&to=2026-11-29`;

function orders(...statuses: string[]): ReportOrder[] {
    return statuses.map((status) => ({
        created_at: "2026-11-15T10:00:00.000Z", scheduled_date: null, status, delivered_at: null,
        contact_count: 1, city: "Baghdad", governorate_code: "BG", validated_governorate_code: null,
        rejection_reason: null, phone: "07701234567", needs_attention: false, attention_reasons: null,
        source: "manual", is_return: false, notes: null, price: 10000,
        refund_status: null, is_replacement: null, order_id: null, ad_channel: null,
    }));
}

describe("OrdersFunnel", () => {
    const funnel = calculateOrderFunnel(orders("new", "no_response", "no_response", "cancelled", "confirmed", "in_transit", "rejected", "delivered", "completed", "return_pending"));

    it("links each leak that Orders can list to that chip for the report's days", () => {
        const { container } = inLanguage("ar", <OrdersFunnel funnel={funnel} returns={{ count: 0, value: null }} ordersHref={ordersHref} onOpenReturns={() => {}} />);
        const noAnswer = container.querySelector('[data-leak="noResponse"]');
        expect(noAnswer?.tagName).toBe("A");
        expect(noAnswer?.getAttribute("href")).toBe(ordersHref("no_response"));
        expect(noAnswer?.textContent).toBe("2 ما ردّوا");
        expect(container.querySelector('[data-leak="inTransit"]')?.getAttribute("href")).toBe(ordersHref("in_transit"));
        // No Orders chip lists the not-yet-called or came-back orders on their own: plain text, not a dead link.
        expect(container.querySelector('[data-leak="waiting"]')?.tagName).toBe("SPAN");
        expect(container.querySelector('[data-leak="returnedAfter"]')?.tagName).toBe("SPAN");
    });

    it("shows each step's count and its share of what arrived", () => {
        const { container } = inLanguage("en", <OrdersFunnel funnel={funnel} returns={{ count: 0, value: null }} ordersHref={ordersHref} onOpenReturns={() => {}} />);
        expect(container.querySelector('[data-step="arrived"]')?.textContent).toBe("Arrived10");
        // Delivered and completed both reached the customer: 2 of 10.
        expect(container.querySelector('[data-step="delivered"] [data-share]')?.textContent).toBe("20%");
        expect(container.querySelector('[data-step="shipped"] [data-share]')?.textContent).toBe("50%");
        expect(screen.queryByTestId("funnel-returns")).toBeNull();
    });

    it("counts the period's refunds under the funnel in the right Arabic form", () => {
        inLanguage("ar", <OrdersFunnel funnel={funnel} returns={{ count: 9, value: null }} ordersHref={ordersHref} onOpenReturns={() => {}} />);
        expect(screen.getByTestId("funnel-returns").textContent).toBe("9 استرجاعات بهاي الفترة");
    });
});

describe("ReportsAlerts", () => {
    it("shows nothing when no order needs a hand", () => {
        const { container } = inLanguage("ar", <ReportsAlerts flags={[]} noResponse={0} ordersHref={ordersHref} />);
        expect(container.innerHTML).toBe("");
    });

    it("turns the no-answer orders into a strip that opens them, beside the flagged orders", () => {
        const { container } = inLanguage("ar", (
            <ReportsAlerts
                flags={[{ flagType: "invalid_address", label: "Invalid Address", count: 7, severity: "medium" }]}
                noResponse={45}
                ordersHref={ordersHref}
            />
        ));
        const address = container.querySelector('[data-alert="invalid_address"]');
        expect(address?.textContent).toContain("7 طلبات عنوانها مو كامل");
        expect(address?.getAttribute("href")).toBe("/orders?attention=true");
        const call = container.querySelector('[data-alert="no_response"]');
        expect(call?.textContent).toContain("45 طلب ما ردّوا، تستاهل اتصال ثاني");
        expect(call?.getAttribute("href")).toBe(ordersHref("no_response"));
        // The setup guide's reports stop points at this block.
        expect(container.querySelector('[data-guide="attention-flags"]')).not.toBeNull();
    });
});

describe("CityPerformance", () => {
    const city = (name: string, orders: number, days: number): CityPerformanceMetrics => ({
        city: name, totalOrders: orders, delivered: orders - 1, rejected: 1,
        deliveryRate: 90, avgDeliveryDays: days, noResponse: 0, trend: "stable",
    });

    it("ranks the cities by volume and writes day counts in the report language", () => {
        const data = [city("Erbil", 5, 2), city("Basra", 9, 3), city("Najaf", 7, 4), city("Mosul", 1, 1)];
        const { container } = inLanguage("ar", <CityPerformance data={data} />);
        const ranked = Array.from(container.querySelectorAll("[data-city-row] td:first-child")).map((td) => td.textContent);
        expect(ranked).toEqual(["Basra", "Najaf", "Erbil", "Mosul"]);
        expect(container.textContent).toContain("3 يوم");
        expect(container.textContent).not.toMatch(/\dd\b/);
    });

    it("writes a same-day delivery in hours and an untimed city as «—», never «0.0 يوم» or «-»", () => {
        const data = [city("Basra", 9, 0.25), city("Najaf", 7, 0), city("Erbil", 5, 2.5)];
        const { container } = inLanguage("ar", <CityPerformance data={data} />);
        const text = container.textContent ?? "";
        expect(text).toContain("6 ساعة");
        expect(text).toContain("2.5 يوم");
        expect(text).toContain("—");
        expect(text).not.toMatch(/0\.0 يوم|(?<!\d)0 ساعة|\.0 يوم/);
    });
});

function returnsData(over: Partial<ReturnAnalyticsMetrics>): ReturnAnalyticsMetrics {
    return {
        totalReturns: 9, totalReturnValue: 342000, returnRate: 4.7, avgReturnValue: 38000,
        returnsByReason: [{ reason: NO_RETURN_REASON, count: 9, percentage: 100, totalAmount: 342000, avgAmount: 38000, topCity: "بغداد" }],
        returnsByCity: [{ city: "بغداد", count: 9, totalAmount: 342000 }],
        returnTrend: "stable",
        ...over,
    };
}

describe("ReturnBreakdown", () => {
    it("labels the return rate and never ranks a missing reason as the top reason", () => {
        const { container } = inLanguage("ar", <ReturnBreakdown data={returnsData({})} />);
        expect(container.querySelector("[data-return-rate]")?.textContent).toBe("4.7% من المسلّمة");
        expect(container.querySelector("[data-return-insight]")?.textContent).toBe("ما انسجّل سبب لأي مرتجع بهاي الفترة");
        expect(container.textContent).toContain("بلا سبب مسجَّل");
        expect(container.textContent).not.toContain("مو محدد");
    });

    it("names the most common recorded reason even when unrecorded ones outnumber it", () => {
        const data = returnsData({
            returnsByReason: [
                { reason: NO_RETURN_REASON, count: 6, percentage: 66.7, totalAmount: 1, avgAmount: 1, topCity: "بغداد" },
                { reason: "المقاس صغير", count: 3, percentage: 33.3, totalAmount: 1, avgAmount: 1, topCity: "البصرة" },
            ],
        });
        const { container } = inLanguage("ar", <ReturnBreakdown data={data} />);
        expect(container.querySelector("[data-return-insight]")?.textContent).toBe("أكثر سبب للمرتجعات: المقاس صغير");
    });
});
