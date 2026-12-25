/// <reference types="vitest/globals" />

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { discountCodeSchema, type LocaleCode, type StoreConfigV2, type DiscountCode } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { EditorLocaleProvider } from "@/lib/editor-locale-context";

const rpc = vi.fn();
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

const plan = vi.hoisted(() => ({ allowed: true }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.allowed, needs: "growth", plan: plan.allowed ? "growth" : "starter" }),
}));

import { DiscountsScreen } from "./discounts-screen";
import { useUpgradeStore } from "@/store/use-upgrade-store";

const TENANT = "00000000-0000-4000-8000-000000000001";

afterEach(() => {
    cleanup();
    plan.allowed = true;
    useUpgradeStore.getState().hide();
});
beforeEach(() => {
    rpc.mockReset();
    rpc.mockImplementation(async () => ({ data: [], error: null }));
});

function makeBuilder(discounts?: DiscountCode[]) {
    const setConfig = vi.fn();
    const config = {
        schema_version: 2,
        pages: [],
        commerce: discounts ? { discounts } : undefined,
    } as unknown as StoreConfigV2;
    return { builder: { config, setConfig } as unknown as UseStoreBuilderV2Return, setConfig, config };
}

function renderScreen(builder: UseStoreBuilderV2Return, locale: LocaleCode = "en"): void {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui: ReactElement = <DiscountsScreen builder={builder} tenantId={TENANT} onClose={() => {}} />;
    render(
        <QueryClientProvider client={qc}>
            <EditorLocaleProvider value={locale}>{ui}</EditorLocaleProvider>
        </QueryClientProvider>,
    );
}

function applyLast(setConfig: ReturnType<typeof vi.fn>, config: StoreConfigV2): StoreConfigV2 {
    const updater = setConfig.mock.calls.at(-1)?.[0] as (c: StoreConfigV2) => StoreConfigV2;
    return updater(config);
}

describe("DiscountsScreen", () => {
    it("offers the cart page's box for codes while a code runs and the box is off", () => {
        const { builder, config } = makeBuilder([{ code: "HALA", kind: "percent", value: 10, enabled: true }]);
        const patchField = vi.fn();
        const summary = { id: "s", type: "cart_summary", base: {} as Record<string, unknown> };
        const withCart = { ...builder, patchField, config: { ...config, pages: [{ page_id: "home", sections: [] }, { page_id: "cart", sections: [summary] }] } } as unknown as UseStoreBuilderV2Return;
        renderScreen(withCart);
        fireEvent.click(screen.getByTestId("discounts-show-box"));
        expect(patchField).toHaveBeenCalledWith(["pages", 1, "sections", 0, "base", "show_promo_input"], true);
        cleanup();

        summary.base.show_promo_input = true;
        renderScreen(withCart);
        expect(screen.queryByTestId("discounts-no-box")).toBeNull();
    });

    it("shows the empty state and adds a first code", () => {
        const { builder, setConfig, config } = makeBuilder();
        renderScreen(builder);
        expect(screen.getByTestId("discounts-screen")).toBeTruthy();
        fireEvent.click(screen.getByTestId("discounts-empty-add"));
        const next = applyLast(setConfig, config).commerce?.discounts;
        expect(next).toHaveLength(1);
        expect(next?.[0]).toMatchObject({ kind: "percent", enabled: true });
    });

    it("edits a code + value", () => {
        const { builder, setConfig, config } = makeBuilder([
            { code: "OLD", kind: "percent", value: 10, enabled: true },
        ]);
        renderScreen(builder);
        fireEvent.change(screen.getByTestId("discount-code-0"), {
            target: { value: "SAVE20" },
        });
        expect(applyLast(setConfig, config).commerce?.discounts?.[0].code).toBe("SAVE20");
        fireEvent.change(screen.getByTestId("discount-value-0"), {
            target: { value: "25" },
        });
        expect(applyLast(setConfig, config).commerce?.discounts?.[0].value).toBe(25);
    });

    it("removes a code", () => {
        const { builder, setConfig, config } = makeBuilder([
            { code: "A", kind: "fixed", value: 5000 },
        ]);
        renderScreen(builder);
        fireEvent.click(screen.getByTestId("discount-remove-0"));
        expect(applyLast(setConfig, config).commerce?.discounts).toHaveLength(0);
    });
});

describe("DiscountsScreen use limits", () => {
    it("shows once per phone ON for a code saved before the switch existed", () => {
        const { builder } = makeBuilder([{ code: "OLD", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        expect(screen.getByTestId("discount-once-per-phone-0").getAttribute("aria-checked")).toBe("true");
        expect((screen.getByTestId("discount-max-uses-0") as HTMLInputElement).value).toBe("");
    });

    it("turns once per phone off and back on", () => {
        const { builder, setConfig, config } = makeBuilder([{ code: "OLD", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        fireEvent.click(screen.getByTestId("discount-once-per-phone-0"));
        expect(applyLast(setConfig, config).commerce?.discounts?.[0].once_per_phone).toBe(false);

        cleanup();
        const off = makeBuilder([{ code: "OLD", kind: "fixed", value: 5000, once_per_phone: false }]);
        renderScreen(off.builder);
        expect(screen.getByTestId("discount-once-per-phone-0").getAttribute("aria-checked")).toBe("false");
        fireEvent.click(screen.getByTestId("discount-once-per-phone-0"));
        expect(applyLast(off.setConfig, off.config).commerce?.discounts?.[0].once_per_phone).toBe(true);
    });

    it("sets a whole-number cap, and an empty field means no cap", () => {
        const { builder, setConfig, config } = makeBuilder([{ code: "W", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        const cap = screen.getByTestId("discount-max-uses-0");
        fireEvent.change(cap, { target: { value: "200" } });
        expect(applyLast(setConfig, config).commerce?.discounts?.[0].max_uses).toBe(200);
        fireEvent.change(cap, { target: { value: "7.9" } });
        expect(applyLast(setConfig, config).commerce?.discounts?.[0].max_uses).toBe(7);

        cleanup();
        const capped = makeBuilder([{ code: "W", kind: "fixed", value: 5000, max_uses: 200 }]);
        renderScreen(capped.builder);
        const field = screen.getByTestId("discount-max-uses-0") as HTMLInputElement;
        expect(field.value).toBe("200");
        fireEvent.change(field, { target: { value: "" } });
        expect(applyLast(capped.setConfig, capped.config).commerce?.discounts?.[0].max_uses).toBeUndefined();
    });

    // Money N-03: checkout refuses a code longer than 64 characters, so the
    // field takes no more, and a longer code saved before says to shorten it.
    it("takes at most 64 characters in the code field", () => {
        const { builder } = makeBuilder([{ code: "W", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        expect(screen.getByTestId("discount-code-0").getAttribute("maxlength")).toBe("64");
        expect(screen.queryByTestId("discount-code-too-long-0")).toBeNull();
    });

    it("loads a longer code saved before the limit and says to shorten it", () => {
        const long = "W".repeat(70);
        const { builder } = makeBuilder([
            { code: "SHORT", kind: "fixed", value: 5000 },
            { code: long, kind: "fixed", value: 5000 },
        ]);
        renderScreen(builder);
        expect((screen.getByTestId("discount-code-1") as HTMLInputElement).value).toBe(long);
        expect(screen.getByTestId("discount-code-too-long-1").textContent).toBe(
            "This code is longer than 64 characters, so checkout can't take it. Shorten it.",
        );
        expect(screen.queryByTestId("discount-code-too-long-0")).toBeNull();
    });

    it("says it in Iraqi Arabic for an Arabic editor", () => {
        const { builder } = makeBuilder([{ code: "W".repeat(65), kind: "fixed", value: 5000 }]);
        renderScreen(builder, "ar");
        expect(screen.getByTestId("discount-code-too-long-0").textContent).toBe(
            "هذا الكود أطول من 64 حرف، فالطلب ما يكدر يستعمله. قصّره.",
        );
    });

    it("holds a huge cap to the largest checkout accepts", () => {
        const { builder, setConfig, config } = makeBuilder([{ code: "W", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        const cap = screen.getByTestId("discount-max-uses-0");
        expect(cap.getAttribute("max")).toBe("999999999");
        fireEvent.change(cap, { target: { value: "99999999999999" } });
        const saved = applyLast(setConfig, config).commerce?.discounts?.[0].max_uses;
        expect(saved).toBe(999_999_999);
        expect(discountCodeSchema.safeParse({ code: "W", kind: "fixed", value: 5000, max_uses: saved }).success).toBe(
            true,
        );
    });

    it("asks the store's counts through the member-checked read", async () => {
        const { builder } = makeBuilder([{ code: "W", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        await waitFor(() => expect(rpc).toHaveBeenCalledWith("coupon_usage_counts", { p_tenant_id: TENANT }));
    });

    it("shows «انستعمل 37 مرة من 200» with a cap and just the count without one", async () => {
        rpc.mockImplementation(async () => ({
            data: [
                { code_lower: "welcome10", used: 37 },
                { code_lower: "eid", used: 2 },
            ],
            error: null,
        }));
        const { builder } = makeBuilder([
            { code: "WELCOME10", kind: "fixed", value: 5000, max_uses: 200 },
            { code: "Eid", kind: "percent", value: 10 },
            { code: "NEW", kind: "percent", value: 10, max_uses: 5 },
        ]);
        renderScreen(builder, "ar");
        await waitFor(() => expect(screen.getByTestId("discount-usage-0").textContent).toBe("انستعمل 37 مرة من 200"));
        expect(screen.getByTestId("discount-usage-1").textContent).toBe("انستعمل مرتين");
        expect(screen.getByTestId("discount-usage-2").textContent).toBe("ما انستعمل بعد");
    });

    it("says when a code is used up", async () => {
        rpc.mockImplementation(async () => ({ data: [{ code_lower: "last", used: 3 }], error: null }));
        const { builder } = makeBuilder([{ code: "LAST", kind: "fixed", value: 5000, max_uses: 3 }]);
        renderScreen(builder);
        await waitFor(() =>
            expect(screen.getByTestId("discount-usage-0").textContent).toBe(
                "Used 3 of 3 · used up, customers can't use it now",
            ),
        );
    });

    it("says it could not load the counts, and tries again", async () => {
        rpc.mockImplementation(async () => ({ data: null, error: { message: "boom", code: "XX000" } }));
        const { builder } = makeBuilder([{ code: "W", kind: "fixed", value: 5000 }]);
        renderScreen(builder);
        await waitFor(() => expect(screen.getByTestId("discounts-usage-error")).toBeTruthy());
        expect(screen.queryByTestId("discount-usage-0")).toBeNull();
        rpc.mockImplementation(async () => ({ data: [{ code_lower: "w", used: 1 }], error: null }));
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(screen.getByTestId("discount-usage-0").textContent).toBe("Used once"));
    });
});

describe("DiscountsScreen on Start (plans phase 2, round 4)", () => {
    it("saves a new code switched off once one is on", () => {
        plan.allowed = false;
        const { builder, setConfig, config } = makeBuilder([{ code: "ONE", kind: "percent", value: 10, enabled: true }]);
        renderScreen(builder);
        expect(screen.getByTestId("plan-locked-row-store.discounts")).toBeTruthy();
        fireEvent.click(screen.getByTestId("discounts-add"));
        const next = applyLast(setConfig, config).commerce?.discounts;
        expect(next?.[1]).toMatchObject({ enabled: false });
    });

    it("opens the upgrade panel instead of switching on a second code", () => {
        plan.allowed = false;
        const { builder, setConfig } = makeBuilder([
            { code: "ONE", kind: "percent", value: 10, enabled: true },
            { code: "TWO", kind: "percent", value: 15, enabled: false },
        ]);
        renderScreen(builder);
        fireEvent.click(screen.getByTestId("discount-enabled-1"));
        expect(setConfig).not.toHaveBeenCalled();
        expect(useUpgradeStore.getState().feature).toBe("store.discounts");
    });

    it("keeps codes on from the trial working and lets one be switched off", () => {
        plan.allowed = false;
        const { builder, setConfig, config } = makeBuilder([
            { code: "ONE", kind: "percent", value: 10, enabled: true },
            { code: "TWO", kind: "percent", value: 15 },
        ]);
        renderScreen(builder);
        expect(screen.getByTestId("plan-locked-row-store.discounts")).toBeTruthy();
        fireEvent.click(screen.getByTestId("discount-enabled-0"));
        expect(applyLast(setConfig, config).commerce?.discounts?.[0].enabled).toBe(false);
    });

    it("a first code goes on as usual", () => {
        plan.allowed = false;
        const { builder, setConfig, config } = makeBuilder();
        renderScreen(builder);
        expect(screen.queryByTestId("plan-locked-row-store.discounts")).toBeNull();
        fireEvent.click(screen.getByTestId("discounts-empty-add"));
        expect(applyLast(setConfig, config).commerce?.discounts?.[0]).toMatchObject({ enabled: true });
    });
});
