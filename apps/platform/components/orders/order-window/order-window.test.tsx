import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Circle } from "lucide-react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
const split = vi.hoisted(() => ({ canUndo: false, isUndoing: false, undo: vi.fn() }));
vi.mock("@/hooks/use-open-split", () => ({ useOpenSplit: () => split }));

import { OrderWindowFooter } from "./order-window-footer";
import { OrderWindowStatus, STATUS_ENDS, STATUS_PATH, STATUS_SIDE } from "./order-window-status";

afterEach(cleanup);

const ALL_STATUSES = [...STATUS_PATH, ...STATUS_SIDE, ...STATUS_ENDS];

/** Just the parts of the window's model these two rows read. */
function view(order: Partial<Order>, overrides: Partial<OrderDetailsView> = {}): Partial<OrderDetailsView> {
    return {
        order: { id: "o1", order_id: "4261207012", status: "confirmed", items: [], ...order } as Order,
        onStatusUpdate: async () => ({ success: true }),
        isEditing: false,
        isSaving: false,
        isUpdatingStatus: false,
        isSendingTemplate: false,
        hasUnsavedEdits: false,
        showDeleteConfirm: false,
        handleStatusChange: vi.fn(),
        handleSendTemplate: vi.fn(),
        handleWhatsApp: vi.fn(),
        handleReorder: vi.fn(),
        handleCancel: vi.fn(),
        setShowSplitDialog: vi.fn(),
        orderStatusLabel: (status) => `label:${status}`,
        quickActions: ALL_STATUSES.map((status) => ({ status, label: `label:${status}`, icon: Circle, bgColor: "", textColor: "", hoverColor: "", borderColor: "" })),
        primeEdit: { review: null, view: null, requestSave: vi.fn(), confirm: vi.fn(), back: vi.fn() } as unknown as OrderDetailsView["primeEdit"],
        ...overrides,
    };
}

function Row({ part, m }: { part: "status" | "footer"; m: Partial<OrderDetailsView> }) {
    const { t } = useLanguage();
    const model = { ...m, t } as OrderDetailsView;
    return part === "status" ? <OrderWindowStatus m={model} /> : <OrderWindowFooter m={model} />;
}

function renderRow(part: "status" | "footer", m: Partial<OrderDetailsView>) {
    localStorage.setItem("schneiders_language", "ar");
    return render(
        <LanguageProvider>
            <Row part={part} m={m} />
        </LanguageProvider>,
    );
}

describe("order window: status row", () => {
    it("shows the road as pills and keeps the other statuses behind one button", () => {
        const { container } = renderRow("status", view({ status: "confirmed" }));
        const shown = [...container.querySelectorAll("[data-status-option]")].map((el) => el.getAttribute("data-status-option"));
        expect(shown).toEqual(STATUS_PATH);
        expect(container.querySelector("[data-status-more]")).toBeTruthy();
    });

    it("shows an order that sits off the road as a pill of its own", () => {
        const { container } = renderRow("status", view({ status: "no_response" }));
        const current = container.querySelectorAll("[data-current]");
        expect(current).toHaveLength(1);
        expect(current[0].getAttribute("data-status-option")).toBe("no_response");
    });

    it("marks the current status and does not let it be pressed again", () => {
        const { container } = renderRow("status", view({ status: "confirmed" }));
        const current = container.querySelectorAll("[data-current]");
        expect(current).toHaveLength(1);
        expect(current[0].getAttribute("data-status-option")).toBe("confirmed");
        expect((current[0] as HTMLButtonElement).disabled).toBe(true);
    });

    it("hands a press to the model", () => {
        const m = view({ status: "confirmed" });
        const { container } = renderRow("status", m);
        fireEvent.click(container.querySelector('[data-status-option="in_transit"]') as HTMLButtonElement);
        expect(m.handleStatusChange).toHaveBeenCalledWith("in_transit");
    });

    it("is hidden while the order is being edited", () => {
        const { container } = renderRow("status", view({ status: "in_transit" }, { isEditing: true }));
        expect(container.firstChild).toBeNull();
    });

    it("keeps every side and closing status reachable", () => {
        expect([...STATUS_PATH, ...STATUS_SIDE, ...STATUS_ENDS]).toEqual(ALL_STATUSES);
    });
});

describe("order window: footer", () => {
    it("offers the confirmation template only on a new order", () => {
        renderRow("footer", view({ status: "new" }));
        expect(screen.getByText("دز رسالة التأكيد")).toBeTruthy();
        cleanup();
        renderRow("footer", view({ status: "confirmed" }));
        expect(screen.queryByText("دز رسالة التأكيد")).toBeNull();
        expect(screen.getByText("افتح واتساب")).toBeTruthy();
    });

    it("offers to take a split back while it can be, and asks once before doing it", () => {
        renderRow("footer", view({ status: "confirmed" }));
        expect(screen.queryByText("تراجع عن التقسيم")).toBeNull();
        cleanup();
        split.canUndo = true;
        renderRow("footer", view({ status: "confirmed" }));
        fireEvent.click(screen.getByText("تراجع عن التقسيم"));
        expect(split.undo).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText("اضغط مرة ثانية حتى نتراجع"));
        expect(split.undo).toHaveBeenCalledTimes(1);
        split.canUndo = false;
    });

    it("offers a split only when there is more than one product to split", () => {
        const item = { product_id: "p", name: "عطر", quantity: 1, price: 1000 };
        renderRow("footer", view({ status: "confirmed", items: [item] as Order["items"] }));
        expect(screen.queryByText("قسّم الطلب")).toBeNull();
        cleanup();
        renderRow("footer", view({ status: "confirmed", items: [item, { ...item, product_id: "q" }] as Order["items"] }));
        expect(screen.getByText("قسّم الطلب")).toBeTruthy();
    });

    it("hides delete when the page gave the window no way to delete", () => {
        renderRow("footer", view({ status: "new" }));
        expect(screen.queryByText("احذف الطلب")).toBeNull();
    });

    it("while editing, says when something is unsaved and saves through the Prime check", () => {
        const m = view({ status: "confirmed" }, { isEditing: true, hasUnsavedEdits: true });
        renderRow("footer", m);
        expect(screen.getByText("اكو تعديلات ما انحفظت")).toBeTruthy();
        fireEvent.click(screen.getByText("حفظ التعديلات"));
        expect(m.primeEdit?.requestSave).toHaveBeenCalled();
        cleanup();
        renderRow("footer", view({ status: "confirmed" }, { isEditing: true }));
        expect(screen.queryByText("اكو تعديلات ما انحفظت")).toBeNull();
    });
});
