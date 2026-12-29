/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ShareDialog } from "./share-dialog";

vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn() } }));

const url = "https://noon.usefermi.com";
const open = () => render(<ShareDialog url={url} businessName="أزياء نون" onClose={() => {}} locale="ar" />);

afterEach(cleanup);

describe("the share window", () => {
    it("opens WhatsApp with the shop's link ready to send", () => {
        open();
        const send = screen.getByRole("link", { name: "دزّه بالواتساب" });
        expect(new URL(send.getAttribute("href")!).searchParams.get("text")).toBe(url);
        expect(send.getAttribute("target")).toBe("_blank");
    });

    it("copies the link and says so", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
        open();
        fireEvent.click(screen.getByRole("button", { name: "انسخ الرابط" }));
        expect(await screen.findByRole("button", { name: "انتسخ!" })).toBeTruthy();
        expect(writeText).toHaveBeenCalledWith(url);
    });
});
