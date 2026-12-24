import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: { serial?: string }) => (vars?.serial ? `${key} ${vars.serial}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));

import { ReturnSerials } from "./return-serials";

const scan = (value: string) => {
    const box = screen.getByPlaceholderText("serials.checkPlaceholder");
    fireEvent.change(box, { target: { value } });
    fireEvent.submit(box);
};

afterEach(cleanup);

describe("ReturnSerials", () => {
    it("says when the piece is the one that went out, however its number is typed", () => {
        render(<ReturnSerials serials={["SN-7741-A", "SN-7741-B"]} />);
        scan("sn 7741 b");
        expect(screen.getByText("SN-7741-B").parentElement?.dataset.seen).toBe("true");
        expect(screen.getByText("SN-7741-A").parentElement?.dataset.seen).toBe("false");
        expect(screen.getByRole("status").textContent).toBe("serials.checkRight");
    });
    it("says when it is another piece", () => {
        render(<ReturnSerials serials={["SN-7741-A"]} />);
        scan("SN-9999");
        expect(screen.getByRole("alert").textContent).toBe("serials.checkWrong SN-9999");
        expect(screen.getByText("SN-7741-A").parentElement?.dataset.seen).toBe("false");
    });
});
