// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";

vi.mock("@tanstack/react-query", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: null }) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => ({ known: true, adds: true, canChange: true, setAdds: vi.fn() }) }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: undefined, isError: false }) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
const fetched = vi.hoisted(() => ({ authedFetch: vi.fn() }));
vi.mock("@/lib/authed-fetch", () => fetched);
// Panels that read the store's data or the microphone: not what this test is about.
vi.mock("../order-customer-risk-panel", () => ({ OrderCustomerRiskPanel: () => null }));
vi.mock("../prime-district-field", () => ({ PrimeDistrictField: () => null }));
vi.mock("./prime-phone-hint", () => ({ PrimePhoneHint: () => null }));
vi.mock("@/components/voice/voice-mic-button", () => ({ VoiceMicButton: () => null }));

import { useCreateOrderModel } from "./use-create-order-model";
import { CreateOrderCustomerSection } from "./create-order-customer-section";

afterEach(cleanup);

/** New Order's customer fields, with the chat screenshot picker the details section has. */
function Form() {
    const m = useCreateOrderModel({ open: true, onClose: () => {}, onCreate: async () => ({ success: true }) });
    return (
        <>
            <input type="file" aria-label="chat screenshot" onChange={m.handleImageUpload} />
            <button
                type="button"
                onClick={() => {
                    m.setFormData((form) => ({ ...form, phone: "+964 770 000 0003" }));
                    m.setErrors({ phone: "orders.create.errPhoneInvalid" });
                }}
            >
                a number in the +964 form, refused on create
            </button>
            <button type="button" onClick={() => m.handleOrderTypeChange("delivery")}>delivery</button>
            <button type="button" onClick={() => void m.handleCreate()}>create</button>
            <CreateOrderCustomerSection m={m} />
        </>
    );
}

const misread: ScreenshotOrder = {
    customer_name: "زينب علي", phone: "0770000003", secondary_phone: "077012345678", city: "بغداد", address: "الكرادة", notes: "",
    payment: "", delivery: "", source: "", lines: [], phone_issue: "too_short", secondary_phone_issue: "too_long",
};

const phoneFields = () => screen.getAllByPlaceholderText("07XX XXX XXXX");

/**
 * A3b: the line a screenshot fill puts under a phone that is not an Iraqi
 * mobile stays when the merchant only passes through the field; a change,
 * including the one normalising makes on leaving it, clears it.
 */
describe("New Order phone fields on leaving them", () => {
    it("keep what a fill said is wrong while the number is as it was", async () => {
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: misread }), { status: 200 }));
        render(<Form />);
        fireEvent.change(screen.getByLabelText("chat screenshot"), { target: { files: [new File(["x"], "chat.jpg", { type: "image/jpeg" })] } });
        await screen.findByText("orders.create.readPhoneShort");
        const [phone, secondary] = phoneFields();
        expect(phone.getAttribute("data-error")).toBe("true");

        fireEvent.focus(phone);
        fireEvent.blur(phone);
        fireEvent.focus(secondary);
        fireEvent.blur(secondary);
        expect(screen.getByText("orders.create.readPhoneShort")).toBeTruthy();
        expect(screen.getByText("orders.create.readPhoneLong")).toBeTruthy();
        expect(phone.getAttribute("data-error")).toBe("true");
        expect((phone as HTMLInputElement).value).toBe("0770 000 003");
    });

    it("clear the line once leaving the field changes the number to its 07 form", () => {
        render(<Form />);
        fireEvent.click(screen.getByRole("button", { name: "a number in the +964 form, refused on create" }));
        expect(screen.getByText("orders.create.errPhoneInvalid")).toBeTruthy();

        const [phone] = phoneFields();
        fireEvent.focus(phone);
        fireEvent.blur(phone);
        expect(screen.queryByText("orders.create.errPhoneInvalid")).toBeNull();
        expect((phone as HTMLInputElement).value).toBe("0770 000 0003");
    });
});

/** Audit A-03: the errors were only red text, tied to nothing. */
describe("New Order refused with the customer's details empty", () => {
    it("says what is wrong on each field and puts the cursor in the first one", async () => {
        Element.prototype.scrollIntoView = () => {};
        render(<Form />);
        fireEvent.click(screen.getByRole("button", { name: "delivery" }));
        fireEvent.click(screen.getByRole("button", { name: "create" }));

        const name = screen.getByRole("textbox", { name: /orders\.create\.customerName/ });
        for (const field of [name, phoneFields()[0]]) {
            expect(field.getAttribute("aria-invalid")).toBe("true");
            const told = document.getElementById(field.getAttribute("aria-describedby") ?? "");
            expect(told?.getAttribute("role")).toBe("alert");
            expect(told?.textContent).toContain("orders.create.err");
        }
        await waitFor(() => expect(document.activeElement).toBe(name));
    });
});
