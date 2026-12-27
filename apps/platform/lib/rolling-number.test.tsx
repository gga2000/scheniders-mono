import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RollingNumber } from "@scheniders/ui/rolling-number";

describe("rolling number", () => {
    it("is plain text, so tests, screen readers and copy see the number", () => {
        const { container, rerender } = render(<RollingNumber from={0} value={12450} format={(n) => `${n.toLocaleString("en-US")} د.ع`} />);
        expect(container.textContent).toBe("12,450 د.ع");
        rerender(<RollingNumber value={9000} />);
        expect(container.textContent).toBe("9,000");
    });
});
