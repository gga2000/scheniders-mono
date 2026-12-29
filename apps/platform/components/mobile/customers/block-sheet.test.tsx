// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" }, balooDigits: { variable: "" } }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));

import { BlacklistDialog } from "@/components/orders/blacklist-dialog";

afterEach(cleanup);

const open = (mode: "add" | "remove", onConfirm = vi.fn(async () => {}), onClose = vi.fn()) => {
    render(<BlacklistDialog open onClose={onClose} mode={mode} customerName="نور" customerPhone="07801231231" existingEntry={mode === "remove" ? { id: "1", phone: "7801231231", reason: "تهديد", notes: null, added_by: null, created_at: "" } as never : null} onConfirm={onConfirm} />);
    return { onConfirm, onClose };
};

it("a phone blocks with a reason: the button waits for one, then sends it with the notes", async () => {
    const { onConfirm, onClose } = open("add");
    const waits = await screen.findByRole("button", { name: "phone.block.pickReason" });
    expect(waits).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("radio", { name: "orders.blacklist.reasonPreset.fakeOrders" }));
    fireEvent.change(screen.getByLabelText("orders.blacklist.additionalNotes"), { target: { value: " مرتين " } });
    fireEvent.click(screen.getByRole("button", { name: "orders.blacklist.blockCustomer" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onConfirm).toHaveBeenCalledWith("orders.blacklist.reasonPreset.fakeOrders", "مرتين");
});

it("another reason is written by hand", async () => {
    const { onConfirm } = open("add");
    fireEvent.click(await screen.findByRole("radio", { name: "orders.blacklist.reasonPreset.other" }));
    expect(screen.getByRole("button", { name: "phone.block.pickReason" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("orders.blacklist.reason", { selector: "input" }), { target: { value: "يسب" } });
    fireEvent.click(screen.getByRole("button", { name: "orders.blacklist.blockCustomer" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("يسب", undefined));
});

it("lifting a block shows why it was there", async () => {
    const { onConfirm } = open("remove");
    expect(await screen.findByText("تهديد")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "orders.blacklist.unblock" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(undefined, undefined));
});
