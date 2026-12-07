/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCardLook } from "./use-card-look";

describe("useCardLook", () => {
    beforeEach(() => localStorage.clear());

    it("is the new card by default and remembers a switch to the classic one", () => {
        const a = renderHook(() => useCardLook());
        expect(a.result.current[0]).toBe("new");
        act(() => a.result.current[1]("classic"));
        expect(a.result.current[0]).toBe("classic");
        expect(localStorage.getItem("ordersCardLook")).toBe("classic");
        // Every card on the page follows the switch at once.
        const b = renderHook(() => useCardLook());
        expect(b.result.current[0]).toBe("classic");
        act(() => b.result.current[1]("new"));
        expect(a.result.current[0]).toBe("new");
    });
});
