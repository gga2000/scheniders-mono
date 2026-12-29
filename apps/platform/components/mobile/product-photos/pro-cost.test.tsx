import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import { ProCost } from "./pro-cost";

/** What the merchant reads about money before making photos. */

const line = (freeLeft: number, count = 1, open = 0, feeIqd = 100) => {
    const { container } = render(<LanguageProvider><ProCost offer={{ on: true, freeLeft, planPhotos: 0, packLeft: 0, packs: [], feeIqd, lookFeeIqd: 250, setFeeIqd: 500, triesEach: 3, shopLook: null }} count={count} open={open} /></LanguageProvider>);
    // The marks that hold an amount together are not read.
    return container.textContent?.replace(/[\u2066-\u2069]/g, "");
};

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe("the money line", () => {
    it("counts the free photos while they cover everything chosen", () => {
        expect(line(20)).toBe("باقيلك 20 صورة مجانية");
        expect(line(2, 2)).toBe("باقيلك صورتين مجانية");
        expect(line(1)).toBe("باقيلك صورة وحدة مجانية");
    });

    it("says the fee, and the most it can come to, for what is not free", () => {
        expect(line(0)).toBe("100 د.ع إذا استعملتها، وإذا لا ما تدفع شي");
        expect(line(0, 12)).toBe("100 د.ع للصورة اللي تستعملها، أكثر شي 1,200 د.ع");
        expect(line(3, 5)).toBe("3 مجانية، والباقي 100 د.ع للصورة اللي تستعملها، أكثر شي 200 د.ع");
    });

    it("does not promise a free place that an undecided photo may still take", () => {
        expect(line(2, 1, 2)).toBe("100 د.ع إذا استعملتها، وإذا لا ما تدفع شي");
        expect(line(4, 3, 2)).toBe("2 مجانية، والباقي 100 د.ع للصورة اللي تستعملها، أكثر شي 100 د.ع");
    });

    it("never speaks of money where there is no fee", () => {
        expect(line(0, 12, 0, 0)).toBe("مجانية لمتجرك");
    });

    it("says the same in English", () => {
        localStorage.setItem("schneiders_language", "en");
        expect(line(20)).toBe("20 free photos left");
        expect(line(3, 5)).toMatch(/^3 free, the rest .*100.* for each one you use, .*200.* at most$/);
    });
});
