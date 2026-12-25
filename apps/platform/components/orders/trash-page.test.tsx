import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const rights = vi.hoisted(() => ({ canRestore: true }));

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }) }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => rights.canRestore, isLoading: false }) }));
vi.mock("@/app/actions/deleted-orders", () => ({
    getDeletedOrders: async () => ({
        success: true,
        data: [{ id: "o1", order_id: "4261225001", sequence_number: 1, customer_name: "Ali", phone: "07701234567", price: 25000, delivery_fee: 5000, is_return: false, status: "new", created_at: "2026-12-25T08:00:00Z", deleted_at: "2026-12-25T09:00:00Z", items: [] }],
    }),
    restoreDeletedOrder: vi.fn(),
}));

import TrashPage from "@/app/orders/trash/page";

afterEach(cleanup);

describe("the trash page", () => {
    it("lets who may delete orders restore them", async () => {
        rights.canRestore = true;
        render(<TrashPage />);
        expect(await screen.findByText("4261225001")).toBeTruthy();
        expect(screen.getByText("orders.trash.restore")).toBeTruthy();
        expect(screen.getByText("orders.trash.subtitle")).toBeTruthy();
    });

    it("shows the list to everyone else without the restore button", async () => {
        rights.canRestore = false;
        render(<TrashPage />);
        expect(await screen.findByText("4261225001")).toBeTruthy();
        expect(screen.queryByText("orders.trash.restore")).toBeNull();
        expect(screen.getByText("orders.trash.subtitleLookOnly")).toBeTruthy();
    });
});
