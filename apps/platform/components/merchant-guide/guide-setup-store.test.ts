/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useFoldedCard, useGuideSetup } from "./guide-setup-store";

afterEach(() => useGuideSetup.setState({ folded: null }));

describe("useFoldedCard: a basics card folded into its pill", () => {
    it("folds and opens", () => {
        const card = renderHook(() => useFoldedCard("shop"));
        expect(card.result.current[0]).toBe(false);
        act(() => card.result.current[1](true));
        expect(card.result.current[0]).toBe(true);
        act(() => card.result.current[1](false));
        expect(card.result.current[0]).toBe(false);
    });

    it("lasts while the card is away, and ends when another card comes up", () => {
        const first = renderHook(() => useFoldedCard("product"));
        act(() => first.result.current[1](true));
        first.unmount();
        expect(renderHook(() => useFoldedCard("product")).result.current[0]).toBe(true);

        const next = renderHook(({ card }) => useFoldedCard(card), { initialProps: { card: "product" } });
        next.rerender({ card: "find-product" });
        expect(next.result.current[0]).toBe(false);
        // The folded card opened again later (a finished step, from the track) comes open too.
        next.rerender({ card: "product" });
        expect(next.result.current[0]).toBe(false);
    });
});
