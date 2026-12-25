import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RollingNumber, splitNumber, wheelTurns } from "@scheniders/ui/rolling-number";

/** The digit a wheel shows once it has turned to `end`. */
const shown = (turns: ReturnType<typeof wheelTurns>) => turns.map((w) => ((w.end % 10) + 10) % 10).reverse().join("");

describe("rolling number", () => {
    it("is plain text, so tests, screen readers and copy see the number", () => {
        const { container, rerender } = render(<RollingNumber from={0} value={12450} format={(n) => `${n.toLocaleString("en-US")} د.ع`} />);
        expect(container.textContent).toBe("12,450 د.ع");
        rerender(<RollingNumber value={9000} />);
        expect(container.textContent).toBe("9,000");
    });

    it("rolls only the number, never the words around it", () => {
        expect(splitNumber("IQD 1,284,500")).toEqual({ before: "IQD ", digits: "1,284,500", after: "" });
        expect(splitNumber("2.35%")).toEqual({ before: "", digits: "2.35", after: "%" });
        expect(splitNumber("—")).toEqual({ before: "", digits: "—", after: "" });
    });

    it("ends every wheel on the new number", () => {
        for (const [from, to] of [["0", "1,284,500"], ["999", "1,000"], ["1,000", "999"], ["47", "48"], ["48", "47"], ["30", "3"]] as const) {
            const up = Number(to.replace(/,/g, "")) > Number(from.replace(/,/g, ""));
            expect(shown(wheelTurns(from, to, up))).toBe(to.replace(/,/g, ""));
        }
    });

    it("turns up for more, down for less, and never more than a turn and a half", () => {
        for (const w of wheelTurns("47", "152", true)) expect(w.end).toBeGreaterThanOrEqual(w.start);
        for (const w of wheelTurns("152", "47", false)) expect(w.end).toBeLessThanOrEqual(w.start);
        for (const w of wheelTurns("0", "9,876,543", true)) expect(w.end - w.start).toBeLessThanOrEqual(19);
    });

    it("carries on from where the wheels are when the next change comes early", () => {
        const [ones] = wheelTurns("48", "49", true, [7.4, 4]);
        expect(ones.start).toBe(7.4);
        expect(ones.end).toBeCloseTo(9);
    });
});
