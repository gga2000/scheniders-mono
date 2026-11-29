/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { WaseetAccess } from "@/lib/waseet-access";

// Settings › Al-Waseet and Finances › Payouts for a store that is not on the
// shared Al-Waseet account (new-merchant test C8): a clear status in place of
// buttons that every call refuses with 403.

const state: { access: { data: WaseetAccess | undefined; isPending: boolean; isError: boolean } } = {
    access: { data: undefined, isPending: true, isError: false },
};

vi.mock("next/link", () => ({
    default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
        <a href={href} className={className}>{children}</a>
    ),
}));
vi.mock("@/hooks/use-waseet-access", () => ({ useWaseetAccess: () => state.access }));

const { WaseetGate } = await import("./waseet-gate");

const ON: WaseetAccess = { enabled: true, canRead: true, canManage: true, canSeeMoney: true };
const OFF: WaseetAccess = { enabled: false, canRead: false, canManage: false, canSeeMoney: false };

const renderGate = (props: { note?: string; needs?: "money" } = {}) =>
    render(
        <LanguageProvider>
            <WaseetGate {...props}>
                <button type="button">اختبار الاتصال</button>
            </WaseetGate>
        </LanguageProvider>,
    );

beforeEach(() => {
    state.access = { data: undefined, isPending: true, isError: false };
});
afterEach(() => {
    cleanup();
    localStorage.removeItem("schneiders_language");
});

describe("WaseetGate", () => {
    it("a store not switched on: says so, how to ask, how to ship meanwhile, and offers no Waseet button", () => {
        state.access = { data: OFF, isPending: false, isError: false };
        renderGate();

        expect(screen.getByText("الوسيط مو مشغّل لمتجرك بعد")).toBeTruthy();
        expect(screen.getByText("ربط الوسيط يشتغل بس للمتاجر اللي شغّلناه إلها. راسل الدعم حتى نشغّله لمتجرك.")).toBeTruthy();
        expect(screen.getByText(/دخّل التوصيلات بإيدك/)).toBeTruthy();
        expect(screen.getByRole("button", { name: "راسل الدعم" })).toBeTruthy();
        expect(screen.getByRole("link", { name: "افتح الطلبات" }).getAttribute("href")).toBe("/orders");
        expect(screen.queryByRole("button", { name: "اختبار الاتصال" })).toBeNull();
    });

    it("adds the line for the screen it sits on", () => {
        state.access = { data: OFF, isPending: false, isError: false };
        renderGate({ note: "فواتير الوسيط تطلع هنا من يتشغّل." });
        expect(screen.getByText("فواتير الوسيط تطلع هنا من يتشغّل.")).toBeTruthy();
    });

    it("a switched-on store sees the Waseet screen as before", () => {
        state.access = { data: ON, isPending: false, isError: false };
        renderGate();
        expect(screen.getByRole("button", { name: "اختبار الاتصال" })).toBeTruthy();
        expect(screen.queryByTestId("waseet-not-enabled")).toBeNull();
    });

    it("money screens tell a member who may not see the money who can", () => {
        state.access = { data: { ...ON, canManage: false, canSeeMoney: false }, isPending: false, isError: false };
        renderGate({ needs: "money" });
        expect(screen.getByText("بس صاحب المتجر يشوف فواتير الوسيط.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "اختبار الاتصال" })).toBeNull();
    });

    it("calls nothing while it checks", () => {
        renderGate();
        expect(screen.getByText("دا نتأكد من الوسيط…")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "اختبار الاتصال" })).toBeNull();
    });

    it("if the check fails, the screen shows as before (the routes still refuse)", () => {
        state.access = { data: undefined, isPending: false, isError: true };
        renderGate();
        expect(screen.getByRole("button", { name: "اختبار الاتصال" })).toBeTruthy();
    });

    it("reads in English too", async () => {
        localStorage.setItem("schneiders_language", "en");
        state.access = { data: OFF, isPending: false, isError: false };
        renderGate();
        await waitFor(() => expect(screen.getByText("Al-Waseet is not switched on for your store yet")).toBeTruthy());
        expect(screen.getByRole("button", { name: "Message support" })).toBeTruthy();
        expect(screen.getByRole("link", { name: "Open orders" })).toBeTruthy();
    });
});
