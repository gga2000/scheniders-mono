import { describe, it, expect, vi, afterEach } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { IqdInput } from "./iqd-input";

afterEach(cleanup);

describe("IqdInput", () => {
    it("shows thousands separators while typing too, and keeps the caret after the same digit", () => {
        function Box() {
            const [v, setV] = useState(95000);
            return <IqdInput value={v} onChange={setV} aria-label="price" />;
        }
        render(<Box />);
        const input = screen.getByLabelText("price") as HTMLInputElement;
        expect(input.value).toBe("95,000");
        input.focus();
        // A 1 typed after the 9: "915,000" with the caret after the 1, then shown as 915,000.
        input.setSelectionRange(2, 2);
        fireEvent.change(input, { target: { value: "915,000", selectionStart: 2, selectionEnd: 2 } });
        expect(input.value).toBe("915,000");
        expect(input.selectionStart).toBe(2);
        // A fourth zero moves a comma: the caret stays after the digit it followed.
        fireEvent.change(input, { target: { value: "915,0000", selectionStart: 8, selectionEnd: 8 } });
        expect(input.value).toBe("9,150,000");
        expect(input.selectionStart).toBe(9);
    });

    it("ignores a letter typed by mistake and reads an empty box as nothing", () => {
        const onChange = vi.fn();
        render(<IqdInput value={25000} onChange={onChange} aria-label="price" />);
        const input = screen.getByLabelText("price");
        fireEvent.change(input, { target: { value: "25,000x" } });
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: "" } });
        expect(onChange).toHaveBeenCalledWith(0);
    });

    it("takes the number out of a price pasted with words, never a guess between two", () => {
        const onChange = vi.fn();
        render(<IqdInput value={0} onChange={onChange} aria-label="price" />);
        const paste = (text: string) => fireEvent.paste(screen.getByLabelText("price"), { clipboardData: { getData: () => text } });
        paste("25,000 د.ع");
        paste("السعر ٢٥.٠٠٠ دينار");
        expect(onChange.mock.calls).toEqual([[25000], [25000]]);
        paste("بدل 30,000 صار 25,000");
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    it("reads Arabic digits and pasted separators as a number", () => {
        const onChange = vi.fn();
        render(<IqdInput value={0} onChange={onChange} aria-label="price" />);
        fireEvent.change(screen.getByLabelText("price"), { target: { value: "١٥٬٠٠٠" } });
        expect(onChange).toHaveBeenCalledWith(15000);
    });
});
