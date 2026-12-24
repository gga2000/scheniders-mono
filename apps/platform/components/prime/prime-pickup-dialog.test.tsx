// The pickup message: today's facts in it, sent to a saved number, and an administrator's own numbers and wording.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { translations } from "@/lib/i18n";

const t = (key: string, vars?: Record<string, string | number>) => (translations.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? `{${k}}`));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "en" }), useTextDir: () => "ltr" }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-store-name", () => ({ useStoreName: () => ({ data: "Rose" }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const open = vi.hoisted(() => vi.fn());
vi.mock("@/lib/open-whatsapp-chat", () => ({ openWhatsAppChat: open }));
const contacts = vi.hoisted(() => ({ data: { contacts: [{ name: "Branch", phone: "07701234567" }], message: null as string | null }, isError: false, save: vi.fn() }));
vi.mock("@/hooks/use-prime-contacts", () => ({ usePrimeContacts: () => contacts }));

import { PrimePickupDialog } from "./prime-pickup-dialog";

const show = (admin = true) => render(<PrimePickupDialog waiting={{ parcels: 4, cash: 120500 }} admin={admin} onClose={vi.fn()} />);
const READY = "Hello, 4 parcels are ready for pickup, 120,500 IQD in total. Please send the driver today. Rose";

describe("PrimePickupDialog", () => {
    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    it("sends the ready message, or what was typed over it, to a saved number", () => {
        show();
        const box = screen.getByLabelText("Message") as HTMLTextAreaElement;
        expect(box.value).toBe(READY);
        fireEvent.click(screen.getByRole("button", { name: "Send on WhatsApp" }));
        expect(open).toHaveBeenLastCalledWith("07701234567", READY, t);
        fireEvent.change(box, { target: { value: "Come at 5" } });
        fireEvent.click(screen.getByRole("button", { name: "Send on WhatsApp" }));
        expect(open).toHaveBeenLastCalledWith("07701234567", "Come at 5", t);
    });

    it("saves the numbers, leaves out a row without one, and says when a number is refused", async () => {
        contacts.save.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        show();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.click(screen.getByRole("button", { name: "Add a number" }));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await screen.findByRole("alert");
        expect(contacts.save).toHaveBeenCalledWith({ contacts: [{ name: "Branch", phone: "07701234567" }], message: null });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(screen.queryByRole("button", { name: "Save" })).toBeNull());
    });

    it("lets a member send but not change the numbers", () => {
        show(false);
        expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
        expect(screen.getByRole("button", { name: "Send on WhatsApp" })).toBeTruthy();
    });
});
