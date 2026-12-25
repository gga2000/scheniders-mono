// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { ProductState } from "@/lib/products/product-state";
import { ProductStateChip } from "./product-state-chip";

afterEach(cleanup);

const text = (state: ProductState): string =>
    render(
        <LanguageProvider>
            <ProductStateChip state={state} />
        </LanguageProvider>,
    ).container.textContent ?? "";

describe("product state chip", () => {
    it("counts the days left in proper Arabic", () => {
        expect(text({ key: "runsOut", days: 0 })).toBe("يخلص اليوم");
        expect(text({ key: "runsOut", days: 1 })).toBe("يخلص بيوم");
        expect(text({ key: "runsOut", days: 2 })).toBe("يخلص بيومين");
        expect(text({ key: "runsOut", days: 4 })).toBe("يخلص بـ 4 أيام");
        expect(text({ key: "surplus", days: 120 })).toBe("زايد، يكفي 120 يوم");
        expect(text({ key: "surplus", days: 13320 })).toBe("زايد، يكفي أكثر من سنة");
    });

    it("has a phrase for every state", () => {
        for (const key of ["belowCost", "neverSold", "sleeping", "noCost", "fast", "slow"] as const) {
            expect(text({ key })).not.toContain("products.state");
        }
    });
});
