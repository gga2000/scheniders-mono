// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const shop = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, role: "admin", updateSetting: vi.fn(async () => ({ success: true })) }));
vi.mock("@/hooks/use-settings", async (original) => ({
    ...(await original<typeof import("@/hooks/use-settings")>()),
    useSettings: () => ({ settings: shop.settings, updateSetting: shop.updateSetting }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ role: shop.role }) }));

import { useDispatchCourier } from "./use-dispatch-courier";

const desk = () => renderHook(() => useDispatchCourier()).result.current;

beforeEach(() => {
    Object.assign(shop, { settings: {}, role: "admin" });
    shop.updateSetting.mockClear();
});

describe("useDispatchCourier", () => {
    it("starts a shop that picked nothing on its own driver", () => {
        expect(desk().courier).toBe("other");
    });

    it("keeps what the shop picked, and what else is saved beside it", async () => {
        shop.settings = { dispatch: { courier: "prime", cutoff: "18:00" } };
        const { courier, setCourier } = desk();
        expect(courier).toBe("prime");
        await act(async () => void (await setCourier("other")));
        expect(shop.updateSetting).toHaveBeenCalledWith("dispatch", { courier: "other", cutoff: "18:00" });
    });

    it("is the owner's to change, not the staff's", () => {
        expect(desk().canChange).toBe(true);
        shop.role = "employee";
        expect(desk().canChange).toBe(false);
    });
});
