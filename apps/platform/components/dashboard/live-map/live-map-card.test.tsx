// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import { calculateGovernorateMetrics } from "@/lib/analytics/governorate-metrics";
import type { MapOrder } from "@/lib/analytics/map-arrivals";
import { LiveMapCard } from "./live-map-card";
import type { StagedArrival } from "./use-map-arrivals";

vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: React.ComponentProps<"a">) => <a {...props} onClick={(event) => event.preventDefault()} /> }));

const order = (id: string, customer_name: string, code: string | null, price: number): MapOrder => ({
    id,
    created_at: new Date().toISOString(),
    customer_name,
    governorate_code: code,
    validated_governorate_code: null,
    price,
});
const sara = order("o-sara", "سارة", "BAS", 44750);
const ali = order("o-ali", "علي", "BGD", 29750);
const book = [sara, ali, order("o-3", "نور", "BGD", 1000), order("o-4", "مريم", null, 2000)];

const show = (more: Partial<React.ComponentProps<typeof LiveMapCard>> = {}) => {
    const props = {
        ...calculateGovernorateMetrics(book.map((o) => ({ ...o, status: "new" }))),
        period: "today" as const,
        newest: book,
        known: true,
        arrivals: [] as StagedArrival[],
        onStage: vi.fn(),
        onArrivalGone: vi.fn(),
        showsMoney: false,
        onOpen: vi.fn(),
        ...more,
    };
    render(<LiveMapCard {...props} />, { wrapper: LanguageProvider });
    return props;
};
/** The number under the card's title. */
const total = () => screen.getByRole("heading").nextElementSibling?.textContent;

afterEach(cleanup);

describe("Home's map card", () => {
    it("counts every order and says how many have no governorate", () => {
        show();
        expect(total()).toBe("4");
        expect(screen.getByText("من محافظتين · 1 بلا محافظة")).toBeTruthy();
    });

    it("opens the two newest orders, and the big map from anywhere else", () => {
        const { onOpen } = show();
        const links = within(screen.getByRole("list")).getAllByRole("link");
        expect(links.slice(0, 2).map((link) => link.getAttribute("href"))).toEqual(["/orders?order=o-sara", "/orders?order=o-ali"]);
        fireEvent.click(links[0]);
        expect(onOpen).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("img"));
        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("shows prices only where money is shown", () => {
        show();
        expect(screen.queryByText("44,750")).toBeNull();
        cleanup();
        show({ showsMoney: true });
        expect(screen.getByText("44,750")).toBeTruthy();
    });

    it("counts an order that is on its way only once it has landed", () => {
        const arrival = { key: sara.id, code: "BAS", orders: [sara], counted: false };
        show({ arrivals: [{ ...arrival, stage: "waiting" }] });
        expect(total()).toBe("3");
        expect(screen.queryByText("سارة")).toBeNull();
        cleanup();
        show({ arrivals: [{ ...arrival, stage: "landed" }] });
        expect(total()).toBe("4");
        expect(screen.getByText("سارة")).toBeTruthy();
        cleanup();
        show({ arrivals: [{ ...arrival, counted: true, stage: "waiting" }] });
        expect(total()).toBe("4");
    });

    it("lands an order without a governorate too", () => {
        const { onStage, onArrivalGone } = show({ arrivals: [{ key: "o-4", code: null, orders: [book[3]], counted: false, stage: "lit" }] });
        expect(onStage).toHaveBeenCalledWith("o-4", "landed");
        expect(onArrivalGone).toHaveBeenCalledWith("o-4");
    });
});
