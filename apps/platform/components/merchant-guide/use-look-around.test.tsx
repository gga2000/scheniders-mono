// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PagedFoundationStep } from "@/lib/merchant-guide/steps";
import { useLookAround } from "./use-look-around";

type Where = { step: PagedFoundationStep | null; at: string };
const walk = (start: Where) => renderHook(({ step, at }: Where) => useLookAround(step, at), { initialProps: start });

describe("useLookAround: the guide folds while the merchant looks around", () => {
    it("keeps the light on the page the step starts on, and along the way", () => {
        const { result, rerender } = walk({ step: "product", at: "/dashboard" });
        expect(result.current.looking).toBe(false);
        for (const at of ["/products", "/products/new", "/products/12/edit"]) {
            rerender({ step: "product", at });
            expect(result.current.looking).toBe(false);
        }
    });

    it("folds on any other page, and comes back on a press or on the way", () => {
        const { result, rerender } = walk({ step: "product", at: "/dashboard" });
        rerender({ step: "product", at: "/customers" });
        expect(result.current.looking).toBe(true);
        act(() => result.current.resume());
        expect(result.current.looking).toBe(false);
        rerender({ step: "product", at: "/orders" });
        expect(result.current.looking).toBe(true);
        rerender({ step: "product", at: "/products" });
        expect(result.current.looking).toBe(false);
    });

    it("opens the shop from the store pages only", () => {
        const { result, rerender } = walk({ step: "open", at: "/products/new" });
        expect(result.current.looking).toBe(false);
        rerender({ step: "open", at: "/store" });
        expect(result.current.looking).toBe(false);
        rerender({ step: "open", at: "/products" });
        expect(result.current.looking).toBe(true);
    });

    it("a new step starts with its light on, wherever the merchant is", () => {
        const { result, rerender } = walk({ step: "product", at: "/orders" });
        rerender({ step: "product", at: "/customers" });
        expect(result.current.looking).toBe(true);
        rerender({ step: null, at: "/customers" });
        expect(result.current.looking).toBe(false);
        rerender({ step: "open", at: "/customers" });
        expect(result.current.looking).toBe(false);
    });
});
