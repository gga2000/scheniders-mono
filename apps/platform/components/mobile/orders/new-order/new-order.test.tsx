// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";
import type { CreateOrderInput } from "@/types/order";

const shop = vi.hoisted(() => ({ products: [] as unknown[], drafts: [] as unknown[] }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: shop.products, loading: false, pending: false, error: null, refetch: vi.fn() }) }));
vi.mock("@/hooks/use-recent-order-lines", () => ({ useRecentOrderLines: () => ({ data: [] }) }));
vi.mock("@/hooks/use-floor-prices", () => ({ useLineFloors: (lines: readonly unknown[]) => lines.map(() => null), useFloorPrices: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-product-photos", () => ({ useLinePhoto: () => ({ src: undefined, onError: () => {} }) }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: { default_rate: { fee_iqd: 5_000 } } }) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-customer-record", () => ({ useCustomerRecord: () => ({ state: "waiting" }) }));
vi.mock("@/hooks/use-plan-allowance", async (orig) => ({ ...(await orig<typeof import("@/hooks/use-plan-allowance")>()), usePlanAllowance: () => null }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: shop.drafts }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
const fetched = vi.hoisted(() => ({ authedFetch: vi.fn() }));
vi.mock("@/lib/authed-fetch", () => fetched);
// Parts that read the store's data or the microphone: not what these tests are about.
vi.mock("@/components/orders/prime-district-field", () => ({ PrimeDistrictField: () => null }));
vi.mock("@/components/orders/create-order/prime-phone-hint", () => ({ PrimePhoneHint: () => null }));
vi.mock("@/components/orders/create-order/prime-fee-line", () => ({ PrimeFeeLine: () => null }));
vi.mock("@/components/voice/voice-mic-button", () => ({ VoiceMicButton: () => null }));
vi.mock("@/components/orders/bulk-upload-modal", () => ({ BulkUploadModal: () => null }));

import { CreateOrderModal } from "@/components/orders/create-order-modal";

const WIDE = window.innerWidth;
beforeAll(() => {
    window.innerWidth = 390;
    Element.prototype.scrollIntoView = () => {};
    Element.prototype.scrollTo = () => {};
});
afterAll(() => { window.innerWidth = WIDE; });
beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("schneiders_language", "ar");
    shop.products = [product("oud", "عود ملكي", 40_000, 9), product("rose", "عطر الورد", 25_000, 1)];
    shop.drafts = [];
});
afterEach(cleanup);

function product(id: string, name: string, price: number, stock: number) {
    return {
        id, name, price, stock_quantity: stock, reserved_quantity: 0, open_box_quantity: 0, low_stock_threshold: 1, created_at: "2026-01-01T00:00:00Z",
        is_archived: false, is_supply: false, is_filler: false, status: "active", product_type: "physical",
    };
}

function newOrder(props: Partial<ComponentProps<typeof CreateOrderModal>> = {}) {
    const sent: CreateOrderInput[] = [];
    const onCreate = vi.fn(async (order: CreateOrderInput) => { sent.push(order); return { success: true as const }; });
    const onClose = vi.fn();
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <LanguageProvider><CreateOrderModal open onClose={onClose} onCreate={onCreate} {...props} /></LanguageProvider>
        </QueryClientProvider>,
    );
    return { sent, onClose, sheet: screen.getByTestId("phone-new-order-sheet") };
}

const button = (name: string | RegExp, inside: HTMLElement = document.body) => within(inside).getByRole("button", { name });
const tap = (name: string | RegExp, inside?: HTMLElement) => fireEvent.click(button(name, inside));
/** One of the shop's usual products, by its photo. */
const add = (name: RegExp) => tap(name, screen.getByTestId("phone-order-usual"));
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const total = () => screen.getByTestId("phone-order-total").textContent?.replace(/[^\d,]/g, "");
const create = () => fireEvent.click(screen.getByTestId("phone-order-create"));
/** The form is in reach again once the sheet over it has gone. */
const back = () => screen.findByRole("dialog", { name: "طلب جديد" });
const keys = async (...pressed: string[]) => {
    const pad = await screen.findByTestId("phone-number-sheet");
    for (const key of pressed) tap(key, pad);
    fireEvent.click(screen.getByTestId("phone-number-done"));
    await waitFor(() => expect(screen.queryByTestId("phone-number-sheet")).toBeNull());
};
const pickType = async (name: RegExp) => {
    fireEvent.click(screen.getByTestId("phone-order-type"));
    fireEvent.click(await screen.findByRole("button", { name }));
    await back();
};
const place = async () => {
    fireEvent.click(screen.getByTestId("phone-order-governorate"));
    fireEvent.click(await screen.findByRole("button", { name: /^البصرة/ }));
    await back();
};

describe("a new order on a phone", () => {
    it("goes from two taps on the photos to a saved order", async () => {
        const { sent } = newOrder();
        add(/عود ملكي/);
        add(/عود ملكي/);
        expect(total()).toBe("80,000");
        type("رقم الموبايل", "07701234567");
        type("اسم الزبون", "زينب علي");
        await place();
        type("العنوان الكامل", "العشار، قرب الكورنيش");
        create();
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({
            customer_name: "زينب علي", phone: "07701234567", city: "البصرة", address_details: "العشار، قرب الكورنيش", payment_status: "cod", price: 80_000,
            items: [{ product_id: "oud", quantity: 2, price: 40_000 }],
        });
    });

    it("says on each field what is missing, and puts the cursor in the first one", async () => {
        newOrder();
        create();
        const phone = screen.getByLabelText("رقم الموبايل");
        for (const field of [phone, screen.getByLabelText("اسم الزبون"), screen.getByLabelText("العنوان الكامل")]) {
            expect(field.getAttribute("aria-invalid")).toBe("true");
            expect(document.getElementById(field.getAttribute("aria-describedby") ?? "")?.getAttribute("role")).toBe("alert");
        }
        const empty = button(/اضغط حتى تضيف منتج/);
        await waitFor(() => expect(document.activeElement).toBe(empty));
        add(/عطر الورد/);
        create();
        await waitFor(() => expect(document.activeElement).toBe(phone));
    });

    it("asks a second time where the shelf does not hold that many", async () => {
        const { sent } = newOrder();
        await pickType(/^محل/);
        add(/عطر الورد/);
        add(/عطر الورد/);
        type(/اسم الزبون/, "زينب");
        create();
        const dock = screen.getByTestId("phone-new-order-dock");
        await waitFor(() => expect(dock.dataset.face).toBe("short"));
        expect(dock.textContent).toContain("عطر الورد");
        // Fewer of it: the warning is out of date.
        tap("قلّل العدد", screen.getByTestId("phone-order-lines"));
        await waitFor(() => expect(dock.dataset.face).toBe("create"));
        tap("زيّد العدد", screen.getByTestId("phone-order-lines"));
        await waitFor(() => expect(dock.dataset.face).toBe("short"));
        fireEvent.click(await within(dock).findByRole("button", { name: "كمّل على كل حال" }));
        await waitFor(() => expect(sent).toHaveLength(1));
    });

    it("keeps what was typed when the sheet is closed", () => {
        const { onClose, sheet } = newOrder();
        type("اسم الزبون", "زينب");
        tap("إغلاق", sheet);
        expect(onClose).toHaveBeenCalled();
    });
});

describe("the three kinds of order", () => {
    it("asks a shop's own customer for neither a number nor an address, and says they pay at the shop", async () => {
        const { sent } = newOrder();
        await pickType(/^محل/);
        expect(screen.queryByTestId("phone-order-governorate")).toBeNull();
        add(/عود ملكي/);
        expect(screen.queryByTestId("phone-order-delivery-fee")).toBeNull();
        expect(screen.getByTestId("phone-order-money").textContent).toContain("الزبون يدفع بالمحل");
        type(/اسم الزبون/, "زينب");
        create();
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({ city: "", price: 40_000 });
    });

    it("takes stock out without a customer, for free or at a price", async () => {
        const { sent } = newOrder();
        await pickType(/^مأخوذ/);
        add(/عود ملكي/);
        expect(screen.queryByTestId("phone-order-total")).toBeNull();
        create();
        expect(screen.getByLabelText("الاسم").getAttribute("aria-invalid")).toBe("true");
        type("الاسم", "حسن");
        fireEvent.click(screen.getByRole("radio", { name: "أحدد السعر" }));
        expect(total()).toBe("40,000");
        fireEvent.click(screen.getByRole("radio", { name: "مجاناً" }));
        create();
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({ customer_name: "حسن", items: [{ product_id: "oud", price: 0 }] });
    });
});

describe("the money of a new order", () => {
    it("takes a usual discount with one tap and any other from the pad, in dinars or percent", async () => {
        newOrder();
        add(/عود ملكي/);
        const discount = screen.getByTestId("phone-order-discount");
        tap("2,000", discount);
        expect(total()).toBe("38,000");
        tap(/مبلغ ثاني/, discount);
        await screen.findByTestId("phone-number-sheet");
        tap("خصم %");
        await keys("1", "0");
        expect(total()).toBe("36,000");
        // A percent follows the products.
        add(/عود ملكي/);
        expect(total()).toBe("72,000");
        expect(button("10%", discount).getAttribute("aria-pressed")).toBe("true");
        tap("بلا خصم", discount);
        expect(total()).toBe("80,000");
    });

    it("adds the shop's delivery fee with a switch, and another fee from the pad", async () => {
        newOrder();
        add(/عود ملكي/);
        await place();
        const fee = await screen.findByTestId("phone-order-delivery-fee");
        expect(fee.textContent).toContain("5,000");
        fireEvent.click(within(fee).getByRole("switch"));
        expect(total()).toBe("45,000");
        tap(/أجور التوصيل/, fee);
        await keys("8", "000");
        expect(total()).toBe("48,000");
    });

    it("turns a total typed by hand into a discount", async () => {
        newOrder();
        add(/عود ملكي/);
        tap(/المبلغ اللي يدفعه الزبون/);
        await screen.findByTestId("phone-number-sheet");
        for (const key of ["3", "5", "000"]) tap(key, screen.getByTestId("phone-number-sheet"));
        expect(screen.getByTestId("phone-number-sheet").textContent).toMatch(/ينحسب خصم .*5,000/);
        fireEvent.click(screen.getByTestId("phone-number-done"));
        await back();
        expect(total()).toBe("35,000");
        expect(button("5,000", screen.getByTestId("phone-order-discount")).getAttribute("aria-pressed")).toBe("true");
    });

    it("changes one line's price, count and note from its own sheet", async () => {
        const { sent } = newOrder();
        await pickType(/^محل/);
        add(/عود ملكي/);
        tap(/^غيّر عود ملكي/);
        fireEvent.click(await screen.findByTestId("phone-line-price"));
        await keys("3", "0", "000");
        fireEvent.click(screen.getByTestId("phone-line-quantity"));
        await keys("3");
        type("ملاحظة", "الأسود");
        tap("إغلاق", screen.getByTestId("phone-line-sheet"));
        await back();
        expect(total()).toBe("90,000");
        type(/اسم الزبون/, "زينب");
        create();
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0].items).toMatchObject([{ price: 30_000, quantity: 3, note: "الأسود" }]);
    });
});

describe("the fields few orders need", () => {
    it("wait behind a button each, and show by themselves when they hold something", () => {
        newOrder({ initialData: { customer_name: "زينب", notes: "هدية عيد", items: [{ product_id: "oud", name: "عود ملكي", price: 40_000, quantity: 1 }] } });
        const extras = screen.getByTestId("phone-order-extras");
        expect((within(extras).getByLabelText("ملاحظة على الفاتورة") as HTMLTextAreaElement).value).toBe("هدية عيد");
        expect(within(extras).queryByLabelText("ملاحظة للفريق")).toBeNull();
        tap("ملاحظة للفريق", extras);
        expect(within(extras).getByLabelText("ملاحظة للفريق")).toBeTruthy();
        expect(within(extras).queryByRole("button", { name: "ملاحظة للفريق" })).toBeNull();
    });

    it("say what a gift paid at the door means", () => {
        newOrder();
        const extras = screen.getByTestId("phone-order-extras");
        tap("هدية", extras);
        expect(button("هدية", extras).getAttribute("aria-pressed")).toBe("true");
        expect(extras.textContent).toContain("المستلم يدفع عند الاستلام");
    });
});

/**
 * A3b: the line a screenshot fill puts under a phone that is not an Iraqi
 * mobile stays when the merchant only passes through the field; a change,
 * including the one normalising makes on leaving it, clears it.
 */
describe("a phone number read from a chat photo", () => {
    const misread: ScreenshotOrder = {
        customer_name: "زينب علي", phone: "0770000003", secondary_phone: "077012345678", city: "بغداد", address: "الكرادة", notes: "",
        payment: "", delivery: "", source: "", lines: [], phone_issue: "too_short", secondary_phone_issue: "too_long",
    };

    it("keeps what is wrong with it while the number is as it was, and drops it once it is put right", async () => {
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: misread }), { status: 200 }));
        newOrder();
        fireEvent.change(screen.getByLabelText("صورة محادثة"), { target: { files: [new File(["x"], "chat.jpg", { type: "image/jpeg" })] } });
        const phone = screen.getByLabelText("رقم الموبايل") as HTMLInputElement;
        await waitFor(() => expect(phone.value).toBe("0770 000 003"));
        expect(phone.getAttribute("aria-invalid")).toBe("true");
        // The second number was heard too, so its field shows by itself, with its own line.
        const second = screen.getByLabelText("رقم إضافي") as HTMLInputElement;
        for (const field of [phone, second]) { fireEvent.focus(field); fireEvent.blur(field); }
        expect(phone.getAttribute("aria-invalid")).toBe("true");
        expect(second.closest("[data-error]")).toBeNull();

        fireEvent.change(phone, { target: { value: "+964 770 000 0003" } });
        fireEvent.blur(phone);
        expect(phone.value).toBe("0770 000 0003");
        expect(phone.getAttribute("aria-invalid")).not.toBe("true");
    });
});
