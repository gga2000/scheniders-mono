// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const shop = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, loaded: true, role: "admin", updateSetting: vi.fn(async () => ({ success: true })) }));
vi.mock("@/hooks/use-settings", async (original) => ({
    ...(await original<typeof import("@/hooks/use-settings")>()),
    useSettings: () => ({ settings: shop.settings, loaded: shop.loaded, updateSetting: shop.updateSetting }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ role: shop.role }) }));

import { useAddsDelivery } from "./use-adds-delivery";

const read = () => renderHook(() => useAddsDelivery()).result.current;

afterEach(cleanup);
beforeEach(() => {
    Object.assign(shop, { settings: {}, loaded: true, role: "admin" });
    shop.updateSetting.mockClear();
});

describe("useAddsDelivery", () => {
    it("adds delivery for a shop that said nothing, and not for one that switched it off", () => {
        expect(read()).toMatchObject({ known: true, adds: true });
        shop.settings = { typed_orders: { add_delivery: false } };
        expect(read().adds).toBe(false);
        // Something unreadable is no answer, so it stands as if nothing was said.
        shop.settings = { typed_orders: { add_delivery: "no" } };
        expect(read().adds).toBe(true);
    });

    it("does not know until the shop's settings are in", () => {
        shop.loaded = false;
        expect(read().known).toBe(false);
    });

    it("saves the choice and keeps what else is stored beside it", async () => {
        shop.settings = { typed_orders: { add_delivery: true, source: "phone" } };
        const { setAdds } = read();
        await act(async () => void (await setAdds(false)));
        expect(shop.updateSetting).toHaveBeenCalledWith("typed_orders", { add_delivery: false, source: "phone" });
    });

    it("is the shop's admins' to change", () => {
        expect(read().canChange).toBe(true);
        shop.role = "employee";
        expect(read().canChange).toBe(false);
    });
});
