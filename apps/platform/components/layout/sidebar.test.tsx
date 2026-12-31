/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import type { ReactNode } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

const auth = vi.hoisted(() => ({
    current: {
        user: { id: "u1" },
        profile: null,
        role: null as string | null,
        permissions: [] as string[],
        profileLoaded: false,
        isLoading: false,
        signOut: async () => {},
    },
}));
const booking = vi.hoisted(() => ({ store: false }));
const wholesale = vi.hoisted(() => ({ store: false }));
const sentLists = vi.hoisted(() => ({ waiting: 0 }));
const prime = vi.hoisted(() => ({ current: { connected: false, branchName: null, checked: true } }));

vi.mock("next/navigation", () => ({
    usePathname: () => "/orders",
    useRouter: () => ({ push: () => {} }),
    useSearchParams: () => null,
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => auth.current }));
vi.mock("@/hooks/use-products-query", () => ({ usePrefetchProducts: () => () => {} }));
vi.mock("@/hooks/use-bookings", () => ({ useIsBookingStore: () => booking.store }));
vi.mock("@/hooks/use-tenant", () => ({ useSellsWholesale: () => wholesale.store }));
vi.mock("@/hooks/use-sent-lists-count", () => ({ useSentListsCount: () => sentLists.waiting }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => prime.current }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string, v?: { place?: string }) => (v?.place ? `${k} ${v.place}` : k) }) }));
vi.mock("@/components/ui/notification-center", () => ({ NotificationCenter: () => null }));
vi.mock("@/hooks/use-settings-attention", () => ({ useSettingsAttention: () => [] }));
vi.mock("./quiet-link", () => ({
    QuietLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("./transition-link", () => ({
    TransitionLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { Sidebar } from "./sidebar";

// jsdom has no ResizeObserver; the link list's edge fade watches its size.
class FakeResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
}
vi.stubGlobal("ResizeObserver", FakeResizeObserver);

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

function navLinks(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll("nav a")).map((a) => a.getAttribute("href") ?? "");
}

describe("Sidebar while the role is loading", () => {
    it("shows placeholders, not the short ungated list, before the role is known", () => {
        auth.current = { ...auth.current, role: null, permissions: [], profileLoaded: false };
        const { container } = render(<Sidebar collapsed={true} setCollapsed={() => {}} />);
        expect(navLinks(container)).toEqual([]);
        expect(container.querySelectorAll("nav .animate-pulse").length).toBeGreaterThan(0);
    });

    it("shows the role's full list once the role is known", () => {
        auth.current = { ...auth.current, role: "super_admin", profileLoaded: true };
        const { container } = render(<Sidebar collapsed={true} setCollapsed={() => {}} />);
        const links = navLinks(container);
        expect(links).toContain("/orders");
        expect(links.length).toBeGreaterThan(2);
        expect(container.querySelectorAll("nav .animate-pulse").length).toBe(0);
    });
});

describe("Sidebar bookings", () => {
    it("lists Bookings only for a store that takes bookings", () => {
        auth.current = { ...auth.current, role: "employee", profileLoaded: true };
        booking.store = false;
        expect(navLinks(render(<Sidebar collapsed={true} setCollapsed={() => {}} />).container)).not.toContain("/bookings");
        cleanup();
        booking.store = true;
        expect(navLinks(render(<Sidebar collapsed={true} setCollapsed={() => {}} />).container)).toContain("/bookings");
        booking.store = false;
    });
});

describe("Sidebar wholesale", () => {
    const wholesaleLinks = (role: string, sells: boolean) => {
        auth.current = { ...auth.current, role, profileLoaded: true };
        wholesale.store = sells;
        const links = navLinks(render(<Sidebar collapsed={true} setCollapsed={() => {}} />).container);
        cleanup();
        wholesale.store = false;
        return links.filter((href) => href.startsWith("/wholesale"));
    };

    it("lists the wholesale pages only for a store that sells to shops, and not for an employee", () => {
        expect(wholesaleLinks("admin", false)).toEqual([]);
        expect(wholesaleLinks("admin", true)).toEqual(["/wholesale/shops", "/wholesale/lists", "/wholesale/money", "/wholesale/sides", "/wholesale/goods"]);
        expect(wholesaleLinks("employee", true)).toEqual([]);
    });

    it("counts the lists that shops sent from their own pages, and is quiet when none waits", () => {
        const badge = (waiting: number) => {
            auth.current = { ...auth.current, role: "admin", profileLoaded: true };
            [wholesale.store, sentLists.waiting] = [true, waiting];
            const { container } = render(<Sidebar collapsed={false} setCollapsed={() => {}} />);
            const found = container.querySelector('a[href="/wholesale/lists"] [data-testid="nav-sent-lists"] [aria-hidden]')?.textContent ?? null;
            cleanup();
            [wholesale.store, sentLists.waiting] = [false, 0];
            return found;
        };
        expect(badge(0)).toBeNull();
        expect(badge(2)).toBe("2");
    });
});

describe("Sidebar Prime line", () => {
    const primeLine = (role: string, link: { connected: boolean; checked: boolean }) => {
        auth.current = { ...auth.current, role, profileLoaded: true };
        prime.current = { branchName: null, ...link };
        const { container } = render(<Sidebar collapsed={false} setCollapsed={() => {}} />);
        const text = container.querySelector('nav a[href="/prime"]')?.textContent ?? null;
        cleanup();
        return text;
    };

    it("asks an administrator to link it while the shop is not linked", () => {
        expect(primeLine("admin", { connected: false, checked: true })).toBe("nav.primenav.primeLink");
        expect(primeLine("employee", { connected: false, checked: true })).toBeNull();
        // Not answered yet: nothing is promised.
        expect(primeLine("admin", { connected: false, checked: false })).toBeNull();
    });

    it("is the plain line for everyone once the shop is linked", () => {
        for (const role of ["admin", "employee"]) expect(primeLine(role, { connected: true, checked: true })).toBe("nav.prime");
    });
});

describe("Sidebar brand", () => {
    it("shows the Fermi logo, open and folded, and no old name", () => {
        auth.current = { ...auth.current, role: "super_admin", profileLoaded: true };
        for (const collapsed of [false, true]) {
            const { getByRole, container } = render(<Sidebar collapsed={collapsed} setCollapsed={() => {}} />);
            const brand = getByRole("img", { name: "Fermi" });
            expect(brand.querySelectorAll("svg").length).toBe(2);
            expect(container.textContent).not.toMatch(/Scheniders/);
            cleanup();
        }
    });
});

describe("Sidebar folded page stacks", () => {
    it("puts an arrow only on places with several pages, and opens their pages under the icon", () => {
        auth.current = { ...auth.current, role: "super_admin", profileLoaded: true };
        const { getByRole, queryByRole, container } = render(<Sidebar collapsed={true} setCollapsed={() => {}} />);
        const arrows = Array.from(container.querySelectorAll("[data-rail-stack-toggle]")).map((b) => b.getAttribute("aria-label"));
        expect(arrows).toEqual([
            "nav.showPages nav.customers",
            "nav.showPages nav.products",
            "nav.showPages nav.finances",
            "nav.showPages nav.till",
        ]);
        // On /orders no stack is open, so no page link shows.
        expect(navLinks(container)).not.toContain("/finances?tab=expenses");

        fireEvent.click(getByRole("button", { name: "nav.showPages nav.finances" }));
        const stack = getByRole("group", { name: "nav.finances" });
        expect(Array.from(stack.querySelectorAll("a")).map((a) => a.getAttribute("href"))).toEqual([
            "/finances",
            "/finances?tab=expenses",
            "/finances?tab=salaries",
            "/finances?tab=returns",
            "/finances/advanced",
        ]);
        // Remembered on this computer.
        expect(JSON.parse(window.localStorage.getItem("sidebar-stacks") ?? "{}")).toEqual({ "/finances": true });

        fireEvent.click(getByRole("button", { name: "nav.hidePages nav.finances" }));
        expect(queryByRole("group", { name: "nav.finances" })).toBeNull();
    });

    it("leaves the open sidebar without arrows or stacks", () => {
        auth.current = { ...auth.current, role: "super_admin", profileLoaded: true };
        const { container } = render(<Sidebar collapsed={false} setCollapsed={() => {}} />);
        expect(container.querySelectorAll("[data-rail-stack-toggle]").length).toBe(0);
        expect(container.querySelectorAll('[role="group"]').length).toBe(0);
    });
});
