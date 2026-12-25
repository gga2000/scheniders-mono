import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import type { useOrderDetailsForm } from "@/hooks/use-order-details-form";
import { reportOrderError } from "@/lib/order-telemetry";
import { dropOldOrderEditDrafts, keptFields, orderEditDraftKey, readOrderEditDraft, standingOf, writeOrderEditDraft } from "@/lib/orders/order-edit-draft";
import { holdPageLock, otherOpenPages, pageId } from "@/lib/page-lock";
import type { Order } from "@/types/order";

type Form = Pick<ReturnType<typeof useOrderDetailsForm>, "isEditing" | "changes" | "baseline" | "discountRule" | "credit" | "savedFields" | "startEditing">;
interface UseKeptOrderEditProps extends Form {
    order: Order | null;
    open: boolean;
}

/**
 * Keeps an order's unsaved edit on the device (lib/orders/order-edit-draft)
 * while it is typed, and puts it back when the order is opened after its page
 * reloaded or died. Saving, «إلغاء» and closing the window end the edit, and
 * its copy with it. A phone's sheet also goes at a stray swipe or tap beside
 * it, so there only its close buttons (`forgetEdit`) end the edit.
 */
export function useKeptOrderEdit({ order, open, isEditing, changes, baseline, discountRule, credit, savedFields, startEditing }: UseKeptOrderEditProps) {
    const { user, tenantId } = useAuth();
    const orderId = order?.id;
    const key = user?.id && tenantId && orderId ? orderEditDraftKey(tenantId, user.id, orderId) : null;

    // The form holds the last order's edit for one render after the order changed.
    const edit = isEditing && baseline !== null && baseline.order.id === orderId ? keptFields(baseline.seed, changes) : null;

    /** The copy this window wrote, and the hold on the page's lock that says it is still being typed. */
    const written = useRef<{ key: string; releaseLock: () => void } | null>(null);
    // One report per window: a device that refuses storage would otherwise report on every key press.
    const failureReported = useRef(false);
    const withStorage = <T,>(run: (storage: Storage) => T): T | null => {
        try {
            return run(window.localStorage);
        } catch (err) {
            if (!failureReported.current) {
                failureReported.current = true;
                reportOrderError(err, { operation: "order-edit-draft" });
            }
            return null;
        }
    };

    const forgetEdit = () => {
        const last = written.current;
        if (!last) return;
        withStorage((storage) => storage.removeItem(last.key));
        last.releaseLock();
        written.current = null;
    };

    const kept = edit === null ? null : JSON.stringify([edit, discountRule]);
    const keep = useEffectEvent(() => {
        if (edit === null || written.current?.key !== key) forgetEdit();
        if (edit === null || key === null) return;
        written.current ??= { key, releaseLock: holdPageLock() };
        withStorage((storage) => writeOrderEditDraft(storage, key, { v: 1, savedAt: Date.now(), pageId, ...edit, discountRule, credit }));
    });
    useEffect(() => { keep(); }, [kept, key]);
    // The window went with its page, not by the person's choice: the copy stays, for the next time.
    useEffect(() => () => {
        written.current?.releaseLock();
        written.current = null;
    }, []);

    const [restored, setRestored] = useState<{ orderId: string; orderChanged: boolean } | null>(null);
    const bringBack = useEffectEvent((isOpenElsewhere: (id: string) => boolean) => {
        if (isEditing || key === null || orderId === undefined) return;
        const draft = withStorage((storage) => {
            dropOldOrderEditDrafts(storage, Date.now());
            return readOrderEditDraft(storage, key, Date.now());
        });
        if (!draft || isOpenElsewhere(draft.pageId)) return;
        const standing = standingOf(draft, savedFields());
        if (standing === "saved") {
            withStorage((storage) => storage.removeItem(key));
            return;
        }
        startEditing(draft);
        setRestored({ orderId, orderChanged: standing === "order-changed" });
    });
    useEffect(() => {
        if (!open || key === null) return;
        let left = false;
        otherOpenPages().then(
            (isOpenElsewhere) => { if (!left) bringBack(isOpenElsewhere); },
            (err: unknown) => reportOrderError(err, { operation: "order-edit-draft" }),
        );
        return () => { left = true; };
    }, [open, key]);
    if (restored && !isEditing) setRestored(null);

    return {
        /** Whether something typed waits to be saved. */
        hasUnsavedEdits: edit !== null,
        /** Delete the kept copy, for a close that takes this window away before the edit itself can end. */
        forgetEdit,
        /** Set while the open edit is one that was put back; "order-changed" when somebody changed the same fields since. */
        broughtBack: restored && restored.orderId === orderId ? (restored.orderChanged ? "order-changed" as const : "unsaved" as const) : null,
    };
}
