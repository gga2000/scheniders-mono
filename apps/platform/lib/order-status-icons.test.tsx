// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { OrderStatusIcon } from "./order-status-icons";

afterEach(cleanup);
const icon = (view: HTMLElement) => view.querySelector("svg");

it("plays a status picture only when the status changes on the page", () => {
    const { container, rerender } = render(<OrderStatusIcon status="new" />);
    expect(icon(container)?.classList).not.toContain("status-plays");
    rerender(<OrderStatusIcon status="new" className="h-4" />);
    expect(icon(container)?.classList).not.toContain("status-plays");

    rerender(<OrderStatusIcon status="confirmed" />);
    expect(icon(container)?.classList).toContain("status-plays");
    const turn = icon(container)?.getAttribute("data-turn");
    // The next one starts again, the word beside it too.
    rerender(<OrderStatusIcon status="in_transit" />);
    expect(icon(container)?.dataset.statusIcon).toBe("in_transit");
    expect(icon(container)?.getAttribute("data-turn")).not.toBe(turn);
});
