// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { MapOrder } from "@/lib/analytics/map-arrivals";
import { OrdersWall } from "./orders-wall";

let book: MapOrder[] = [];
const read = <T,>(data: T) => ({ data, isFetching: false, isError: false, refetch: vi.fn() });
const facts = () => book.map((o) => ({ ...o, status: "new", scheduled_date: null, delivered_at: null, completed_at: null, source: null }));
let kept: { of: MapOrder[]; geo: unknown; week: unknown; newest: unknown } | null = null;
const reads = () => (kept?.of === book ? kept : (kept = { of: book, geo: read(facts()), week: read(facts()), newest: read(book) }));

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "shop", session: {}, clientReady: true }) }));
vi.mock("@/hooks/use-dashboard-order-facts", () => ({ useGeoFacts: () => reads().geo, useTrendFacts: () => reads().week }));
vi.mock("@/hooks/use-newest-orders", () => ({ useNewestOrders: () => reads().newest }));
vi.mock("@/hooks/use-order-piece", () => ({ useOrderPiece: () => ({ data: { name: "Envoy" } }) }));
vi.mock("@/hooks/use-dashboard-metrics-query", () => ({ useDashboardRefresh: () => undefined }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: React.ComponentProps<"a">) => <a {...props} /> }));

const order = (id: string, customer_name: string, code: string | null, ago = 0): MapOrder => ({
    id, customer_name, governorate_code: code, validated_governorate_code: null, created_at: new Date(Date.now() - ago).toISOString(),
});
const queries = new QueryClient();
const wall = () => <QueryClientProvider client={queries}><LanguageProvider><OrdersWall /></LanguageProvider></QueryClientProvider>;
const number = () => screen.getByRole("heading").nextElementSibling?.textContent;
const newest = () => document.querySelector("[data-wall-newest]")?.textContent;
const gold = () => [...document.querySelectorAll(".country-name")].map((name) => name.textContent);

beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal("DOMMatrixReadOnly", class { m42 = 0; });
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
    Object.assign(window.SVGElement.prototype, { getBBox: () => ({ x: 0, y: 0, width: 10, height: 10 }) });
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => undefined), cancel: () => undefined }) as unknown as Animation);
});
afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Element.prototype, "animate");
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("the orders wall", () => {
    it("says today's orders and who ordered last, by first name only", () => {
        book = [order("a", "سارة محمود", "KRK"), order("b", "علي", "BGD", 60_000)];
        render(wall());
        expect(number()).toContain("2");
        expect(newest()).toBe("سارة، كركوكEnvoy");
        expect(gold()).toEqual([]);
    });

    it("an order that comes in lights its governorate for a while and turns the number", () => {
        book = [order("a", "سارة", "KRK", 60_000)];
        const { rerender } = render(wall());
        book = [order("c", "زينب كريم", "BAS"), ...book];
        rerender(wall());
        expect(newest()).toContain("سارة");
        act(() => vi.advanceTimersByTime(500));
        expect(newest()).toContain("زينب، البصرة");
        expect(gold()).toEqual(["البصرة"]);
        act(() => vi.advanceTimersByTime(2_700));
        expect(document.querySelector(".country-name")?.hasAttribute("data-out")).toBe(true);
    });

    it("a day without orders says what will happen here", () => {
        book = [];
        render(wall());
        expect(number()).toBe("0");
        expect(screen.getByText("أول طلب اليوم يضوّي محافظته هنا.")).toBeTruthy();
    });
});
