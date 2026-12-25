/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";

vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => null }));

import { OrdersBulkBar, type OrdersBulkActions } from "./orders-bulk-bar";

afterEach(cleanup);

function renderBar(props: Partial<Parameters<typeof OrdersBulkBar>[0]> = {}) {
    const actions = {
        confirm: vi.fn(),
        contacted: vi.fn(),
        deliver: vi.fn(),
        reject: vi.fn(),
        completed: vi.fn(),
        inTransit: vi.fn(),
        noResponse: vi.fn(),
        setNew: vi.fn(),
        archive: vi.fn(),
        remove: vi.fn(),
        suspend: vi.fn(),
        reschedule: vi.fn(),
    } satisfies OrdersBulkActions;
    const onSendTemplate = vi.fn();
    const onClear = vi.fn();
    render(
        <LanguageProvider>
            <OrdersBulkBar selectedCount={3} actions={actions} onSendTemplate={onSendTemplate} onClear={onClear} {...props} />
        </LanguageProvider>,
    );
    return { actions, onSendTemplate, onClear };
}

const openMenu = () => fireEvent.keyDown(screen.getByRole("button", { name: "غيّر الحالة" }), { key: "Enter" });

describe("OrdersBulkBar", () => {
    it("is not there until an order is ticked", () => {
        renderBar({ selectedCount: 0 });
        expect(screen.queryByRole("toolbar")).toBeNull();
    });

    it("reaches every action the two old bars had", () => {
        const { actions, onSendTemplate, onClear } = renderBar();
        for (const name of ["تأكيد", "تأجيل", "أرشفة", "حذف", "إرسال رسالة واتساب", "إلغاء التحديد"]) fireEvent.click(screen.getByRole("button", { name }));
        openMenu();
        const count = screen.getAllByRole("menuitem").length;
        for (let i = 0; i < count; i++) {
            if (i > 0) openMenu();
            fireEvent.click(screen.getAllByRole("menuitem")[i]);
        }
        for (const [name, action] of Object.entries(actions)) expect(action, name).toHaveBeenCalledTimes(1);
        expect(onSendTemplate).toHaveBeenCalledTimes(1);
        expect(onClear).toHaveBeenCalledTimes(1);
    });

    it("has no delete for who may not delete orders", () => {
        const { actions } = renderBar();
        cleanup();
        renderBar({ actions: { ...actions, remove: undefined } });
        expect(screen.queryByRole("button", { name: "حذف" })).toBeNull();
        expect(screen.getByRole("button", { name: "أرشفة" })).toBeTruthy();
    });

    it("offers the rest of the list only when asked to", () => {
        const onSelect = vi.fn();
        renderBar({ selectAll: { count: 240, onSelect } });
        fireEvent.click(screen.getByRole("button", { name: /240/ }));
        expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it("holds every action while one is running", () => {
        const { actions } = renderBar({ disabled: true });
        fireEvent.click(screen.getByRole("button", { name: "حذف" }));
        fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
        expect(actions.remove).not.toHaveBeenCalled();
        expect(actions.confirm).not.toHaveBeenCalled();
    });
});
