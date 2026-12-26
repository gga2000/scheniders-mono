// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const choice = vi.hoisted(() => ({ known: true, adds: true, canChange: true, setAdds: vi.fn(async (_next: boolean) => ({ success: true })) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => choice }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }), useTextDir: () => "rtl" }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));

import { TypedDeliverySwitch } from "./typed-delivery-switch";

afterEach(cleanup);
beforeEach(() => {
    Object.assign(choice, { known: true, adds: true, canChange: true });
    choice.setAdds.mockReset().mockResolvedValue({ success: true });
    toasts.error.mockClear();
});

const control = () => screen.getByRole<HTMLButtonElement>("switch", { name: /settings\.fees\.typed\.title/ });

describe("Settings, delivery on typed orders", () => {
    it("shows the shop's choice in words and saves the other one", async () => {
        render(<TypedDeliverySwitch />);
        expect(control().getAttribute("aria-checked")).toBe("true");
        expect(screen.getByText("settings.fees.typed.on")).toBeTruthy();
        fireEvent.click(control());
        await waitFor(() => expect(choice.setAdds).toHaveBeenCalledWith(false));
        expect(toasts.error).not.toHaveBeenCalled();
    });

    it("says so when it could not be saved", async () => {
        choice.setAdds.mockResolvedValue({ success: false });
        render(<TypedDeliverySwitch />);
        fireEvent.click(control());
        await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("settings.fees.typed.failed"));
    });

    it("is there to read, not to change, for someone who may not", () => {
        Object.assign(choice, { adds: false, canChange: false });
        render(<TypedDeliverySwitch />);
        expect(control().getAttribute("aria-checked")).toBe("false");
        expect(control().disabled).toBe(true);
        expect(screen.getByText("settings.fees.typed.off")).toBeTruthy();
    });

    it("shows nothing until the shop's choice is read", () => {
        choice.known = false;
        render(<TypedDeliverySwitch />);
        expect(screen.queryByRole("switch")).toBeNull();
    });
});
