// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ScreenshotOrder } from "@/lib/orders/screenshot-order";
import type { CreateOrderInput, CreateOrderResult } from "@/types/order";

/** The key and its blanks, so each case shows which line the merchant reads. */
const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "ar" }), useTextDir: () => "rtl" }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
const fetched = vi.hoisted(() => ({ authedFetch: vi.fn() }));
vi.mock("@/lib/authed-fetch", () => fetched);
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
const invalidated = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: invalidated }) }));
const upgrade = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("@/store/use-upgrade-store", () => ({ useUpgradeStore: (pick: (s: typeof upgrade) => unknown) => pick(upgrade) }));

import { BulkUploadModal } from "./bulk-upload-modal";

const bag = { product_id: "bag", name: "حقيبة ظهر جلد", price: 45000, quantity: 1, image_url: "", tag_color: "#22c55e", is_open_box: false };

function read(change: Partial<ScreenshotOrder>): ScreenshotOrder {
    return {
        customer_name: "", phone: "", secondary_phone: "", city: "بغداد", address: "الكرادة قرب ساحة الواثق", notes: "",
        payment: "", delivery: "", source: "", lines: [bag], phone_issue: null, secondary_phone_issue: null, ...change,
    };
}

/** The server's answer to one screenshot. */
const answer = (data: ScreenshotOrder) =>
    fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data }), { status: 200 }));

let shots = 0;
const revoked: string[] = [];

beforeEach(() => {
    shots = 0;
    revoked.length = 0;
    fetched.authedFetch.mockReset();
    Object.values(toasts).forEach((toast) => toast.mockClear());
    // jsdom has no object URLs; each screenshot gets its own preview URL.
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: () => `blob:shot-${++shots}` });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: (url: string) => { revoked.push(url); } });
});
afterEach(cleanup);

function open(onCreate: (order: CreateOrderInput) => Promise<CreateOrderResult>) {
    const onClose = vi.fn();
    render(<BulkUploadModal open onClose={onClose} onCreate={onCreate} />);
    return onClose;
}

/** Picks screenshots in the file picker and waits until each one is read. */
async function pick(count: number) {
    const files = Array.from({ length: count }, (_, i) => new File([new Uint8Array([0xff, 0xd8, 0xff])], `chat-${i}.jpg`, { type: "image/jpeg" }));
    const picker = document.getElementById("bulk-image-upload");
    if (!(picker instanceof HTMLInputElement)) throw new Error("no file picker");
    fireEvent.change(picker, { target: { files } });
    await waitFor(() => expect(fetched.authedFetch).toHaveBeenCalledTimes(count));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /orders\.bulk\.create/ })[0].hasAttribute("disabled")).toBe(false));
}

const createButton = () => screen.getByRole("button", { name: /orders\.bulk\.create/ });

describe("bulk upload: Create", () => {
    it("takes away the rows it made, keeps a failed one with its reason, and closes once every row is made", async () => {
        answer(read({ customer_name: "زينب علي", phone: "07700000003" }));
        answer(read({ customer_name: "حيدر كاظم", phone: "07801112222" }));
        const onCreate = vi.fn<(order: CreateOrderInput) => Promise<CreateOrderResult>>()
            .mockResolvedValueOnce({ success: true })
            .mockResolvedValueOnce({ success: false, error: "ما كدرنا نسوّي الطلب" });
        const onClose = open(onCreate);
        await pick(2);
        expect(createButton().textContent).toContain('orders.bulk.create {"count":2}');

        fireEvent.click(createButton());
        await waitFor(() => expect(screen.queryByDisplayValue("زينب علي")).toBeNull());
        expect(onCreate).toHaveBeenCalledTimes(2);
        expect(onCreate.mock.calls[0][0]).toMatchObject({
            customer_name: "زينب علي", phone: "07700000003", city: "بغداد", items: [bag], price: 45000, delivery_fee: 0, status: "new",
        });
        // The order made is gone with its preview; the one that failed stays, saying why.
        expect(revoked).toEqual(["blob:shot-1"]);
        expect(screen.getByDisplayValue("حيدر كاظم")).toBeTruthy();
        expect(screen.getByText("ما كدرنا نسوّي الطلب")).toBeTruthy();
        expect(toasts.warning).toHaveBeenCalledWith('orders.create.bulkPartial {"ok":1,"failed":1}');
        expect(onClose).not.toHaveBeenCalled();

        // Trying again sends the same key, so a lost answer cannot make the order twice.
        onCreate.mockResolvedValueOnce({ success: true });
        fireEvent.click(createButton());
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(onCreate.mock.calls[2][0].idempotency_key).toBe(onCreate.mock.calls[1][0].idempotency_key);
        expect(revoked).toEqual(["blob:shot-1", "blob:shot-2"]);
        expect(toasts.success).toHaveBeenCalledWith('orders.create.bulkDone {"count":1}');
    });

    it("makes no order of a row without a governorate until one is picked, and only warns about a second number", async () => {
        answer(read({ customer_name: "زينب علي", phone: "07700000003", city: "", secondary_phone: "077012345678", secondary_phone_issue: "too_long" }));
        const onCreate = vi.fn<(order: CreateOrderInput) => Promise<CreateOrderResult>>().mockResolvedValue({ success: true });
        open(onCreate);
        const picker = document.getElementById("bulk-image-upload");
        if (!(picker instanceof HTMLInputElement)) throw new Error("no file picker");
        fireEvent.change(picker, { target: { files: [new File(["x"], "chat.jpg", { type: "image/jpeg" })] } });
        await screen.findByDisplayValue("زينب علي");

        expect(screen.getByText("orders.create.errCity")).toBeTruthy();
        expect(screen.getByText('orders.create.readPhoneLong {"count":1}')).toBeTruthy();
        expect(createButton().hasAttribute("disabled")).toBe(true);

        fireEvent.change(screen.getByRole("combobox", { name: "orders.bulk.governorate" }), { target: { value: "البصرة" } });
        expect(screen.queryByText("orders.create.errCity")).toBeNull();
        // The second number is still said, and does not stop the order.
        expect(screen.getByText('orders.create.readPhoneLong {"count":1}')).toBeTruthy();
        expect(createButton().hasAttribute("disabled")).toBe(false);

        fireEvent.click(createButton());
        await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
        expect(onCreate.mock.calls[0][0]).toMatchObject({ city: "البصرة", secondary_phone: "077012345678" });
    });
});

/** Audit C-02: a screenshot the Gemini budget refused says why on its row. */
describe("bulk upload: the Gemini budget", () => {
    it("says on the row why the screenshot was not read", async () => {
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, error: "x", code: "gemini_store_day" }), { status: 429 }));
        open(vi.fn<(order: CreateOrderInput) => Promise<CreateOrderResult>>());
        const picker = document.getElementById("bulk-image-upload");
        if (!(picker instanceof HTMLInputElement)) throw new Error("no file picker");
        fireEvent.change(picker, { target: { files: [new File(["x"], "chat.jpg", { type: "image/jpeg" })] } });
        expect(await screen.findByText("aiReader.storeDay")).toBeTruthy();
        expect(screen.queryByText("x")).toBeNull();
    });
});

/** Plans phase 2, round 5: Start reads 10 chat photos a month. */
describe("bulk upload: Start's photo reads", () => {
    it("stops at the used-up month, marks the photos left, and opens the upgrade moment once", async () => {
        answer(read({ customer_name: "زينب علي", phone: "07700000003" }));
        fetched.authedFetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, error: "plan_limit_reached", feature: "orders.screenshots", used: 10, limit: 10 }), { status: 403 }));
        open(vi.fn<(order: CreateOrderInput) => Promise<CreateOrderResult>>());
        const picker = document.getElementById("bulk-image-upload");
        if (!(picker instanceof HTMLInputElement)) throw new Error("no file picker");
        const files = [0, 1, 2].map((i) => new File(["x"], `chat-${i}.jpg`, { type: "image/jpeg" }));
        fireEvent.change(picker, { target: { files } });
        await waitFor(() => expect(upgrade.show).toHaveBeenCalledWith("orders.screenshots"));
        // The third photo is never sent: the month is used up.
        expect(fetched.authedFetch).toHaveBeenCalledTimes(2);
        expect(await screen.findAllByText('gate.orders.screenshots.usedUp {"limit":10}')).toHaveLength(2);
        expect(upgrade.show).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(invalidated).toHaveBeenCalledWith({ queryKey: ["plan-allowance", "t1", "screenshot_reads"] }));
    });

    it("lets go of the screenshots left in it when the page is left", async () => {
        answer(read({ customer_name: "زينب علي", phone: "07700000003" }));
        open(vi.fn());
        await pick(1);
        expect(revoked).toEqual([]);
        cleanup();
        expect(revoked).toEqual(["blob:shot-1"]);
    });
});
