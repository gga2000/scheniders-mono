// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/supabase";

const h = vi.hoisted(() => ({ success: vi.fn(), excuse: vi.fn(async () => undefined) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: Object.assign(vi.fn(), { success: h.success }) }));
vi.mock("@/hooks/use-shield-excuse", () => ({ useSetShieldExcused: () => ({ mutateAsync: h.excuse }) }));

import { useCloseOrder } from "./use-close-order";

const order = { id: "o1", order_id: "1", status: "confirmed" } as Order;
const close = (write: (id: string, status: Order["status"]) => Promise<{ success: boolean }>) =>
    renderHook(() => useCloseOrder(write)).result.current(order, "cancelled", "غيّر رأيه", "r1", false);

describe("closing an order from its window", () => {
    beforeEach(() => { vi.clearAllMocks(); });

    it("says it once, with the reason and an undo", async () => {
        expect(await close(async () => ({ success: true }))).toBe(true);
        expect(h.success).toHaveBeenCalledTimes(1);
        expect(h.success.mock.calls[0]?.[1]).toMatchObject({ description: "غيّر رأيه", action: { label: "orders.cxl.undo" } });
    });

    it("never says a failed cancel went through", async () => {
        expect(await close(async () => ({ success: false }))).toBe(false);
        expect(h.success).not.toHaveBeenCalled();
    });

    it("says the undo only once it is written", async () => {
        const answers = [{ success: true }, { success: false }];
        await close(async () => answers.shift() ?? { success: false });
        h.success.mock.calls[0]?.[1].action.onClick();
        await Promise.resolve();
        await Promise.resolve();
        expect(h.success).toHaveBeenCalledTimes(1);
    });
});
