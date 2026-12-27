/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CreateOrderPasteButton } from "./create-order-paste-button";
import type { CreateOrderModel } from "./use-create-order-model";

const handlePastedOrder = vi.fn();
const copied = (readText: () => Promise<string>) => Object.defineProperty(navigator, "clipboard", { value: { readText }, configurable: true });
const show = () => render(<CreateOrderPasteButton m={{ t: (key: string) => key, isReadingMessage: false, messageFilled: false, handlePastedOrder } as unknown as CreateOrderModel} />);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("CreateOrderPasteButton", () => {
    it("one press reads the copied message", async () => {
        copied(async () => " زينب 07701234567 ");
        show();
        fireEvent.click(screen.getByTestId("paste-order"));
        await waitFor(() => expect(handlePastedOrder).toHaveBeenCalledWith("زينب 07701234567"));
        expect(screen.queryByRole("textbox")).toBeNull();
    });

    it("opens a box when the browser refuses, and pasting there is enough", async () => {
        copied(() => Promise.reject(new DOMException("no", "NotAllowedError")));
        show();
        fireEvent.click(screen.getByTestId("paste-order"));
        const box = await screen.findByRole("textbox");
        expect(handlePastedOrder).not.toHaveBeenCalled();
        fireEvent.paste(box, { clipboardData: { getData: () => "زينب" } });
        expect(handlePastedOrder).toHaveBeenCalledWith("زينب");
        await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    });
});
