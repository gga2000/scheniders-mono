import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

import { OrderWindowTotal, readTypedAmount } from "./order-window-total";

afterEach(cleanup);

describe("readTypedAmount", () => {
    it("reads commas and Arabic or Persian digits", () => {
        expect(readTypedAmount("34,750")).toBe(34_750);
        expect(readTypedAmount("٣٤٧٥٠")).toBe(34_750);
        expect(readTypedAmount("۳۴۷۵۰")).toBe(34_750);
        expect(readTypedAmount("")).toBeNull();
        expect(readTypedAmount("abc")).toBeNull();
    });
});

describe("OrderWindowTotal", () => {
    it("hands a higher or lower total over on Enter, and Escape changes nothing", () => {
        const onTotal = vi.fn();
        render(<OrderWindowTotal total={29_750} onTotal={onTotal} />);

        fireEvent.click(screen.getByTitle("orderWindow.total.editHint"));
        const box = screen.getByLabelText("orderWindow.total.edit");
        fireEvent.change(box, { target: { value: "34,750" } });
        fireEvent.keyDown(box, { key: "Enter" });
        expect(onTotal).toHaveBeenCalledWith(34_750);

        fireEvent.click(screen.getByTitle("orderWindow.total.editHint"));
        fireEvent.change(screen.getByLabelText("orderWindow.total.edit"), { target: { value: "1" } });
        fireEvent.keyDown(screen.getByLabelText("orderWindow.total.edit"), { key: "Escape" });
        expect(onTotal).toHaveBeenCalledTimes(1);
    });
});
