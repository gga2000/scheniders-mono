// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const H = vi.hoisted(() => ({ prefetch: vi.fn(), quiet: [] as (() => void)[], tenantId: "t-1" as string | null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ prefetch: H.prefetch }) }));
vi.mock("next/link", () => ({
    default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />,
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: H.tenantId }) }));
vi.mock("@/lib/page-quiet", () => ({
    whenPageQuiet: (_client: unknown, run: () => void) => {
        H.quiet.push(run);
        return () => { H.quiet = H.quiet.filter((r) => r !== run); };
    },
}));

import { noteOpened } from "@/lib/usual-pages";
import { QuietLink } from "./quiet-link";

beforeEach(() => {
    H.prefetch.mockClear();
    H.quiet = [];
    H.tenantId = "t-1";
    localStorage.clear();
    noteOpened("/settings");
    vi.stubGlobal("IntersectionObserver", class {
        constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
        observe() { this.seen([{ isIntersecting: true }]); }
        disconnect() {}
    });
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const link = () => render(
    <QueryClientProvider client={new QueryClient()}>
        <QuietLink href="/settings">s</QuietLink>
    </QueryClientProvider>,
).getByText("s");

describe("QuietLink", () => {
    it("fetches its page once this one is quiet, not before, and never lets next/link do it", () => {
        const a = link();
        expect(a.getAttribute("data-prefetch")).toBe("false");
        expect(H.prefetch).not.toHaveBeenCalled();
        act(() => H.quiet[0]());
        expect(H.prefetch.mock.calls).toEqual([["/settings"]]);
    });

    it("fetches at once when pointed at, and only once", () => {
        const a = link();
        fireEvent.mouseEnter(a);
        fireEvent.focus(a);
        expect(H.prefetch).toHaveBeenCalledTimes(1);
        expect(H.quiet).toEqual([]);
    });

    it("leaves a page this device has not opened lately until it is pointed at", () => {
        localStorage.clear();
        const a = link();
        expect(H.quiet).toEqual([]);
        fireEvent.mouseEnter(a);
        expect(H.prefetch.mock.calls).toEqual([["/settings"]]);
    });

    it("waits for the shop to be known", () => {
        H.tenantId = null;
        link();
        expect(H.quiet).toEqual([]);
    });
});
