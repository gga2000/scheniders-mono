/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Caught } from "@/lib/fermi-caught";
import { FermiCaught } from "./fermi-caught";

const caught = vi.hoisted(() => ({ lines: undefined as Caught[] | undefined }));
vi.mock("@/hooks/use-fermi-caught", () => ({ useFermiCaught: () => ({ data: caught.lines }) }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: React.ComponentProps<"a">) => <a {...props} /> }));

afterEach(cleanup);

describe("FermiCaught", () => {
    it("says nothing before it knows, and on a week with nothing to say", () => {
        caught.lines = undefined;
        const { container, rerender } = render(<FermiCaught />);
        expect(container.innerHTML).toBe("");
        caught.lines = [];
        rerender(<FermiCaught />);
        expect(container.innerHTML).toBe("");
    });

    it("opens the orders behind a number", async () => {
        caught.lines = [{ kind: "confirmed", total: 12, orders: [{ kind: "confirmed", total: 12, id: "u1", order_id: "4261224001", customer_name: "زينب", at: "2026-12-24T09:00:00Z" }] }];
        render(<FermiCaught />);
        const line = screen.getByTestId("fermi-caught-confirmed");
        expect(line.textContent).toContain("12");
        fireEvent.click(line);
        const order = await screen.findByText("زينب");
        expect(order.closest("a")?.getAttribute("href")).toBe("/orders?order=u1");
    });
});
