// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import { PhoneNumberSheet } from "./phone-number-sheet";

afterEach(cleanup);

function pad(props: Partial<React.ComponentProps<typeof PhoneNumberSheet>> = {}) {
    const onDone = vi.fn();
    const onClose = vi.fn();
    render(<LanguageProvider><PhoneNumberSheet open onClose={onClose} title="السعر" value={40_000} thousands onDone={onDone} {...props} /></LanguageProvider>);
    return { onDone, onClose };
}
const press = (...keys: string[]) => keys.forEach((key) => fireEvent.click(screen.getByRole("button", { name: key })));
const shown = () => screen.getByTestId("phone-number-value").textContent;
const done = () => fireEvent.click(screen.getByTestId("phone-number-done"));

describe("the phone's number pad", () => {
    it("starts over with the first key, and hands the number over only on «تمام»", () => {
        const { onDone, onClose } = pad();
        expect(shown()).toBe("40,000");
        press("3", "5", "000");
        expect(shown()).toBe("35,000");
        expect(onDone).not.toHaveBeenCalled();
        done();
        expect(onDone.mock.calls).toEqual([[35_000]]);
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("shortens what stands there with the delete key, down to nothing", () => {
        pad({ value: 25 });
        press("امسح رقم");
        expect(shown()).toBe("2");
        press("امسح رقم", "امسح رقم");
        expect(shown()).toBe("0");
        press("7");
        expect(shown()).toBe("7");
    });

    it("stays at the most it may be, and takes no more digits than it holds", () => {
        const { onDone } = pad({ value: 0, max: 100, unit: "%", thousands: false });
        expect(screen.queryByRole("button", { name: "000" })).toBeNull();
        press("2", "5", "0");
        expect(shown()).toBe("100");
        done();
        expect(onDone).toHaveBeenCalledWith(100);
        cleanup();
        pad({ value: 0, digits: 4 });
        press("1", "2", "000", "3", "4", "5");
        expect(shown()).toBe("1,234");
    });

    it("says what the number comes to, and starts over for another kind of number", async () => {
        function Discount() {
            const [kind, setKind] = useState("amount");
            return (
                <LanguageProvider>
                    <PhoneNumberSheet open onClose={vi.fn()} title="الخصم" kind={kind} value={0} hint={(value) => `يدفع ${50 - value}`} onDone={vi.fn()}>
                        <button type="button" onClick={() => setKind("percent")}>نسبة</button>
                    </PhoneNumberSheet>
                </LanguageProvider>
            );
        }
        render(<Discount />);
        press("2", "0");
        expect(screen.getByText("يدفع 30")).toBeTruthy();
        press("نسبة");
        await waitFor(() => expect(shown()).toBe("0"));
    });
});
