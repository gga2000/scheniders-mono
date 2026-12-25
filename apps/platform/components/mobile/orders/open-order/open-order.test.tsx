import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { OrderDetailsView } from "@/components/orders/order-details/use-order-details-model";
import { useLanguage } from "@/hooks/use-language";
import { formatIQD, formatIQDChange } from "@/lib/utils";
import type { PhoneMark } from "@/lib/orders/phone-marks";
import { useOrderStore } from "@/store/use-order-store";
import type { Order } from "@/types/order";
import { OrderAlerts } from "./order-alerts";
import { OrderCustomer } from "./order-customer";
import { OrderDock } from "./order-dock";
import { OrderFacts } from "./order-facts";
import { OrderMoreSheet } from "./order-more-sheet";
import { OrderNotes } from "./order-notes";
import { OrderProducts } from "./order-products";

/** The sorry credit waiting on the customer's number, and the order's own past. */
const db = vi.hoisted(() => ({ credit: 0, undoStep: { kind: "none" } as { kind: string; to?: string } }));
vi.mock("@/hooks/use-customer-credit", () => ({
    useCreditCard: () => ({ data: { left_iqd: db.credit, days: 60, can_give: true, room_iqd: 5_000, credits: [] } }),
    useGiveCredit: () => ({ mutate: vi.fn(), isPending: false }),
    useTakeBackCredit: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/orders/undo-status", async (real) => ({ ...(await real<typeof import("@/lib/orders/undo-status")>()), readUndoStep: async () => db.undoStep }));
vi.mock("@/hooks/use-process-return", () => ({ useUndoReturn: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("@/components/orders/order-details/split-undo-entry", () => ({ SplitUndoEntry: () => null }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => null }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "t1", role: "admin", permissions: [] }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1", role: "admin", permissions: [] }) }));
vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => ({ getCustomerHistory: () => [] }) }));
vi.mock("@/components/orders/order-page-link", () => ({ OrderPageLink: () => null }));
vi.mock("@/hooks/use-order-line-serials", () => ({ useOrderLineSerials: (_: Order, lines: unknown[]) => ({ views: lines.map(() => ({ serials: [], missing: 0 })), canWrite: false }) }));
vi.mock("@/hooks/use-products-query", () => ({ useProductsQuery: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-short-lines", () => ({ useShortLines: () => ({ short: new Map(), stock: [] }) }));
vi.mock("@/hooks/use-order-code-marks", () => ({ useOrderCodeMark: () => null }));
vi.mock("@/hooks/chat/use-tenant-members", () => ({ useTenantMembers: () => ({ data: [] }) }));

afterEach(cleanup);
beforeEach(() => {
    localStorage.setItem("schneiders_language", "ar");
    db.credit = 0;
});

const baseOrder = {
    id: "o1",
    order_id: "4261207012",
    customer_name: "علي واثق",
    phone: "07727838391",
    city: "بغداد",
    address_details: "حي العامل",
    created_at: "2026-09-07T05:46:00.000Z",
    scheduled_date: null,
    delivery_slot: null,
    payment_status: "cod",
    status: "new",
    price: 44_750,
    discount_amount: 0,
    items: [{ name: "بيرسيفيرون", price: 44_750, quantity: 1 }],
} as unknown as Order;

const PARTS = { customer: OrderCustomer, dock: OrderDock, products: OrderProducts } as const;
type RunProps = Pick<ComponentProps<typeof OrderDock>, "run" | "arriving">;

/** One part of the open order, with only what it reads of the model. */
function Part({ part, m, ...more }: { part: keyof typeof PARTS; m: Partial<OrderDetailsView> } & RunProps) {
    const { t } = useLanguage();
    const Shown = PARTS[part];
    return <Shown m={{ ...m, t } as OrderDetailsView} onZoom={() => {}} {...more} />;
}

function renderPart(part: keyof typeof PARTS, order: Partial<Order> = {}, overrides: Partial<OrderDetailsView> = {}, more: RunProps = {}) {
    const m: Partial<OrderDetailsView> = {
        order: { ...baseOrder, ...order },
        onStatusUpdate: async () => ({ success: true }),
        handleStatusChange: vi.fn(),
        handleEdit: vi.fn(),
        handleWhatsApp: vi.fn(),
        recordContact: vi.fn(),
        credit: 0,
        orderStatusLabel: (status) => `label:${status}`,
        ...overrides,
    };
    const view = render(<LanguageProvider><Part part={part} m={m} {...more} /></LanguageProvider>);
    return { ...view, m };
}

const inArabic = (node: React.ReactNode) => render(<LanguageProvider>{node}</LanguageProvider>);

describe("the one thing an open order waits for", () => {
    const face = () => screen.getByTestId("phone-order-dock").getAttribute("data-face");

    it("rings the customer first, then asks what came of the call", () => {
        const { m } = renderPart("dock");
        expect(face()).toBe("call");
        const call = screen.getByTestId("phone-order-call");
        expect(call.getAttribute("href")).toBe("tel:07727838391");
        fireEvent.click(call);
        expect(face()).toBe("outcome");
        fireEvent.click(screen.getByTestId("phone-order-step"));
        expect(m.handleStatusChange).toHaveBeenCalledWith("confirmed");
    });

    it("takes the answer of a call made from another phone", () => {
        const { m, container } = renderPart("dock");
        fireEvent.click(screen.getByTestId("phone-order-called"));
        fireEvent.click(container.querySelector('[data-outcome="no_response"]') as HTMLElement);
        expect(m.handleStatusChange).toHaveBeenCalledWith("no_response");
    });

    it("asks for the answer straight away when there is no number to ring", () => {
        renderPart("dock", { phone: "123" });
        expect(face()).toBe("outcome");
        expect(screen.queryByTestId("phone-order-call")).toBeNull();
    });

    it("forgets the call when the next order opens", () => {
        const { rerender, m } = renderPart("dock");
        fireEvent.click(screen.getByTestId("phone-order-called"));
        expect(face()).toBe("outcome");
        rerender(<LanguageProvider><Part part="dock" m={{ ...m, order: { ...baseOrder, id: "o2" } }} /></LanguageProvider>);
        expect(face()).toBe("call");
    });

    it("in a run, leaves an order for later, or goes on once it is answered", () => {
        const onNext = vi.fn();
        const run = { progress: null, waiting: true, onNext };
        const { rerender, m } = renderPart("dock", {}, {}, { run });
        expect(screen.getByTestId("phone-run-next").textContent).toBe("خليه بعدين");
        fireEvent.click(screen.getByTestId("phone-order-called"));
        fireEvent.click(screen.getByTestId("phone-run-next"));
        expect(onNext).toHaveBeenCalledTimes(1);
        rerender(<LanguageProvider><Part part="dock" m={{ ...m, order: { ...baseOrder, status: "confirmed" } }} run={{ ...run, waiting: false }} /></LanguageProvider>);
        expect(screen.getByTestId("phone-run-next").textContent).toBe("الطلب اللي بعده");
        rerender(<LanguageProvider><Part part="dock" m={{ ...m, isEditing: true, primeEdit: { requestSave: vi.fn() } as unknown as OrderDetailsView["primeEdit"] }} run={run} /></LanguageProvider>);
        expect(screen.queryByTestId("phone-run-next")).toBeNull();
    });

    it("takes no tap while the next order of a run is only just coming up", () => {
        renderPart("dock", {}, {}, { arriving: true });
        expect(screen.getByTestId("phone-order-dock").firstElementChild?.hasAttribute("inert")).toBe(true);
    });

    it("moves a confirmed order on, and offers only contact on a finished one", () => {
        const { m } = renderPart("dock", { status: "confirmed" });
        expect(face()).toBe("step");
        fireEvent.click(screen.getByTestId("phone-order-step"));
        expect(m.handleStatusChange).toHaveBeenCalledWith("in_transit");
        cleanup();
        renderPart("dock", { status: "completed" });
        expect(face()).toBe("rest");
    });

    it("offers no step to a member who may not change statuses", () => {
        renderPart("dock", {}, { onStatusUpdate: undefined });
        expect(face()).toBe("rest");
        expect(screen.queryByTestId("phone-order-step")).toBeNull();
    });

    it("saves an edit through the Prime check", () => {
        const requestSave = vi.fn();
        renderPart("dock", {}, { isEditing: true, primeEdit: { requestSave } as unknown as OrderDetailsView["primeEdit"] });
        expect(face()).toBe("edit");
        fireEvent.click(screen.getByTestId("phone-order-save"));
        expect(requestSave).toHaveBeenCalled();
    });

    it("keeps the last delete button shut while it counts down", () => {
        renderPart("dock", {}, { showDeleteConfirm: true, deleteCountdown: 3 });
        expect(face()).toBe("delete");
        expect(screen.getAllByRole("button").some((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    });
});

describe("what is in the parcel", () => {
    it("a refund names the pickup fee it keeps and totals what the customer gets, as its banner does", () => {
        // Refund of 44,750 with a 5,000 pickup fee kept: the banner says −39,750.
        const { container } = renderPart("products", { is_return: true, price: -44_750, delivery_fee: 5_000 });
        const fee = container.querySelector("[data-refund-fee-row]");
        expect(fee?.textContent).toContain("رسوم الاسترجاع");
        expect(fee?.textContent).toContain(formatIQD(5_000));
        expect(screen.getByTestId("phone-order-total").textContent).toBe(formatIQD(-39_750));
        expect(container.querySelector("[data-refund-fee-over]")).toBeNull();
    });

    it("a refund that keeps no fee shows no fee line", () => {
        const { container } = renderPart("products", { is_return: true, price: -44_750, delivery_fee: 0 });
        expect(container.querySelector("[data-refund-fee-row]")).toBeNull();
        expect(screen.getByTestId("phone-order-total").textContent).toBe(formatIQD(-44_750));
    });

    it("a refund whose kept fee is more than its items says why its total is 0, and by how much", () => {
        // Items 3,000 refunded, 5,000 pickup fee kept: the payout stops at 0, without a minus on it.
        const { container } = renderPart("products", { is_return: true, price: -3_000, delivery_fee: 5_000, items: [{ name: "قلم", price: 3_000, quantity: 1 }] as Order["items"] });
        const note = container.querySelector("[data-refund-fee-over]");
        expect(note?.textContent).toContain("ماكو فلوس ترجع للزبون");
        expect(note?.textContent).toContain(formatIQD(2_000));
        expect(screen.getByTestId("phone-order-total").textContent).toBe(formatIQD(0));
    });

    it("an older refund row with a positive price shows no such note", () => {
        const { container } = renderPart("products", { is_return: true, price: 44_750, delivery_fee: 5_000 });
        expect(container.querySelector("[data-refund-fee-over]")).toBeNull();
        expect(container.textContent).not.toContain(formatIQD(49_750));
    });

    it("a sale shows its delivery and totals its price", () => {
        const { container } = renderPart("products", { price: 49_750, delivery_fee: 5_000 });
        expect(container.querySelector("[data-refund-fee-row]")).toBeNull();
        expect(container.querySelector("[data-delivery-fee-row]")?.textContent).toContain(formatIQD(5_000));
    });

    it("shows how many of a line, and what was asked for it", () => {
        renderPart("products", { items: [{ name: "بيرسيفيرون", price: 44_750, quantity: 3, note: "بدون كارتون" }] as Order["items"] });
        expect(screen.getByTestId("line-amount").textContent).toBe("×3");
        expect(screen.getByText("بدون كارتون")).toBeTruthy();
    });
});

describe("the customer's sorry credit", () => {
    const sale: Partial<Order> = { items: [{ name: "عطر", price: 40_000, quantity: 1 }] as Order["items"], price: 34_000, discount_amount: 6_000, delivery_fee: 5_000 };

    it("stands on its own line of the bill, beside the shop's discount", () => {
        const { container } = renderPart("products", sale, { credit: 5_000 });
        expect(container.querySelector("[data-credit-row]")?.textContent).toContain(formatIQDChange(-5_000));
        expect(container.textContent).toContain(formatIQDChange(-1_000));
        expect(container.textContent).not.toContain(formatIQDChange(-6_000));
    });

    it("is said before an unfinished checkout becomes an order, never on one that did", () => {
        db.credit = 50_000;
        const cart: Partial<Order> = { ...sale, price: 40_000, discount_amount: 0, status: "pending_checkout", abandoned_cart_at: "2026-12-25T08:00:00Z" };
        // No more than the products cost comes off.
        expect(renderPart("products", cart).container.querySelector("[data-credit-waiting]")?.textContent).toContain("40,000");
        cleanup();
        expect(renderPart("products", { ...cart, status: "contacted" }).container.querySelector("[data-credit-waiting]")).toBeNull();
    });

    it("says beside the customer how much waits on the number", () => {
        db.credit = 2_500;
        renderPart("customer");
        expect(screen.getByRole("button", { name: `رصيده ${formatIQD(2_500)}` })).toBeTruthy();
    });
});

describe("a status set by mistake", () => {
    function More({ m }: { m: Partial<OrderDetailsView> }) {
        const { t } = useLanguage();
        return <OrderMoreSheet m={{ ...m, t } as OrderDetailsView} open onClose={() => {}} onOpenHistory={() => {}} />;
    }
    const open = (order: Partial<Order>) => {
        const m: Partial<OrderDetailsView> = {
            order: { ...baseOrder, ...order },
            onStatusUpdate: async () => ({ success: true }),
            handleStatusChange: vi.fn(),
            isBlacklisted: () => false,
            startOrderConv: { isPending: false } as OrderDetailsView["startOrderConv"],
        };
        inArabic(<More m={m} />);
        return m;
    };

    it("goes back to where the order really was", async () => {
        db.undoStep = { kind: "status", to: "confirmed" };
        const m = open({ status: "delivered" });
        fireEvent.click(screen.getByRole("button", { name: "تراجع عن تغيير الحالة" }));
        await waitFor(() => expect(m.handleStatusChange).toHaveBeenCalledWith("confirmed"));
    });

    it("is not offered on an order that is still on its road", () => {
        open({ status: "confirmed" });
        expect(screen.queryByRole("button", { name: "تراجع عن تغيير الحالة" })).toBeNull();
    });
});

describe("who gets it and where", () => {
    // `whatsapp_contact_slot: null` = nothing is designated; leaving the key out = the value is unknown.
    const known = { whatsapp_contact_slot: null } as Partial<Order>;
    const withSecondary = { ...known, secondary_phone: "07811262261" };

    it("marks the number the customer uses on WhatsApp", () => {
        const { container } = renderPart("customer", { ...withSecondary, whatsapp_contact_slot: "secondary" });
        expect(container.querySelector('[data-phone-slot="secondary"]')?.textContent).toContain("واتساب");
        expect(container.querySelector('[data-phone-slot="primary"]')?.textContent).not.toContain("واتساب");
    });

    it("offers to choose the WhatsApp line only while none is chosen", () => {
        const { m } = renderPart("customer", withSecondary);
        fireEvent.click(screen.getByText("تحديد رقم واتساب"));
        expect(m.handleEdit).toHaveBeenCalled();
        cleanup();
        renderPart("customer", { ...withSecondary, whatsapp_contact_slot: "primary" });
        expect(screen.queryByText("تحديد رقم واتساب")).toBeNull();
        cleanup();
        // The row does not say whether one was chosen.
        renderPart("customer", { secondary_phone: "07811262261" });
        expect(screen.queryByText("تحديد رقم واتساب")).toBeNull();
    });

    it("offers to add a WhatsApp number when the customer gave one number", () => {
        renderPart("customer", known);
        expect(screen.getByText("إضافة رقم واتساب")).toBeTruthy();
    });

    it("rings each number on its own", () => {
        const { container } = renderPart("customer", withSecondary);
        expect([...container.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute("href"))).toEqual(["tel:07727838391", "tel:07811262261"]);
    });

    it("names the Prime area when the order has one", () => {
        renderPart("customer", { prime_district: { id: 344, name: "المنصور", state: "BGD" } });
        expect(screen.getByText("منطقة برايم: المنصور")).toBeTruthy();
        cleanup();
        renderPart("customer");
        expect(screen.queryByText(/منطقة برايم/)).toBeNull();
    });

    it("asks for the address when only the governorate is known", () => {
        const { m } = renderPart("customer", { address_details: "" });
        fireEvent.click(screen.getByText("ضيف العنوان"));
        expect(m.handleEdit).toHaveBeenCalled();
    });
});

describe("the rest of what is known", () => {
    beforeEach(() => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        vi.setSystemTime(new Date("2026-09-07T09:00:00.000Z"));
    });
    afterEach(() => vi.useRealTimers());
    const facts = (order: Partial<Order>) => {
        inArabic(<OrderFacts order={{ ...baseOrder, ...order }} />);
        return screen.getByTestId("phone-order-facts").textContent ?? "";
    };

    it("says whether the order is put off, and to which day", () => {
        expect(facts({})).toContain("مو مجدول");
        cleanup();
        // In the page's language: «9 أيلول», not "9 Sept".
        expect(facts({ scheduled_date: "2026-09-09" })).toContain("9 أيلول");
        cleanup();
        expect(facts({ scheduled_date: "2026-09-07" })).toContain("اليوم");
    });
});

describe("what was written on the order", () => {
    it("lets each note take its own text direction, so «إعادة طلب من #…» reads words first", () => {
        inArabic(<OrderNotes order={{ ...baseOrder, notes: "Reorder from #1261008005", internal_notes: "اتصل بعد الظهر" }} deliverySaid={false} />);
        const reorder = screen.getByText(/إعادة طلب من/);
        expect(reorder.tagName).toBe("P");
        expect(reorder.getAttribute("dir")).toBe("auto");
        expect(screen.getByText("اتصل بعد الظهر").getAttribute("dir")).toBe("auto");
    });

    it("shows nothing when nothing was written", () => {
        const { container } = inArabic(<OrderNotes order={baseOrder} deliverySaid={false} />);
        expect(container.textContent).toBe("");
    });

    it("says why a cancelled order ended", () => {
        const { container } = inArabic(<OrderNotes order={{ ...baseOrder, status: "cancelled", rejection_reason: "غيّر رأيه" }} deliverySaid={false} />);
        expect(container.querySelector('[data-note="reason"]')?.textContent).toContain("غيّر رأيه");
    });

    it("says what was written about the delivery once: here, or in the lines over the page", () => {
        const order = { ...baseOrder, delivery_note: "برايم سجّل 80,000 بدل 85,000" };
        const { container, unmount } = inArabic(<OrderNotes order={order} deliverySaid={false} />);
        expect(container.querySelector('[data-note="delivery"]')?.textContent).toContain("80,000");
        unmount();
        expect(inArabic(<OrderNotes order={order} deliverySaid />).container.textContent).toBe("");
    });
});

describe("what to know before touching an order", () => {
    const pressed: PhoneMark = { id: "reply", tone: "danger", text: "الزبون ضغط إلغاء", detail: "ضغط إلغاء بالواتساب بعد ما تأكد الطلب" };

    it("says in a full line what needs a look, and leaves the rest to its place", () => {
        inArabic(<OrderAlerts marks={[pressed, { id: "gift", tone: "calm", text: "هدية" }, { id: "customer", tone: "calm", text: "3 طلبات" }]} />);
        const lines = screen.getAllByRole("listitem");
        expect(lines).toHaveLength(1);
        expect(lines[0].textContent).toContain("ضغط إلغاء بالواتساب بعد ما تأكد الطلب");
    });

    it("shows nothing for an ordinary order", () => {
        expect(inArabic(<OrderAlerts marks={[{ id: "gift", tone: "calm", text: "هدية" }]} />).container.textContent).toBe("");
    });

    it("names the twin order and where it stands, and a tap opens it", () => {
        const twin = { ...baseOrder, id: "o9", order_id: "4261207009", status: "confirmed" } as Order;
        inArabic(<OrderAlerts marks={[{ id: "duplicate", tone: "danger", text: "مكرر" }]} twins={{ primary: twin, twins: [twin], gapMinutes: 85, sameDay: true, severity: "critical", sharedNumber: "7727838391", matchedOnPrimary: true }} />);
        const line = screen.getByRole("button");
        expect(line.textContent).toContain("طلب مكرر ومؤكد مرتين");
        expect(line.textContent).toContain("عنده الطلب 4261207009 (مؤكد) · نفس اليوم · بفارق ساعة");
        fireEvent.click(line);
        expect(useOrderStore.getState().selectedOrder?.id).toBe("o9");
        useOrderStore.getState().closeOrderDetails();
    });
});
