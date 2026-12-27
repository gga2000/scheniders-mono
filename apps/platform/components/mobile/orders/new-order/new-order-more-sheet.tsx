"use client";

import { Copy, Eraser, FilePen, FlaskConical, Layers, Trash2 } from "lucide-react";
import { useTestFill } from "@/components/orders/create-order/create-order-test-fill";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";

/** Everything the form can do besides creating the order. */
export function NewOrderMoreSheet({ m, open, onClose }: { m: CreateOrderModel; open: boolean; onClose: () => void }) {
    const { t, orderType, isCreating, limitBlocked, canSaveDraft, hasTyped, handleCreate, handleSaveDraft, handleClearFields, handleCancel, setShowBulkUpload } = m;
    const bulk = usePlanFeature("orders.bulk");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const fillTest = useTestFill(m);
    /** Runs a choice and puts the sheet away. */
    const pick = (action: () => void) => () => {
        onClose();
        action();
    };

    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("phone.newOrder.options")} data-testid="phone-new-order-more">
            <div className="space-y-1">
                <PhoneActionRow icon={<Copy />} label={t("orders.create.createAndNew")} hint={t("phone.newOrder.andNewHint")} disabled={isCreating || Boolean(limitBlocked)} onClick={pick(() => void handleCreate(true))} />
                {canSaveDraft && <PhoneActionRow icon={<FilePen />} label={t("orders.drafts.saveButton")} hint={t("orders.drafts.saveTip")} disabled={isCreating || !hasTyped} onClick={pick(handleSaveDraft)} />}
                {orderType !== "take" && (
                    <PhoneActionRow
                        icon={<Layers />}
                        label={t("orders.create.bulkUpload")}
                        trailing={<PlanTabLock feature="orders.bulk" className="me-1 size-5" />}
                        onClick={pick(() => (bulk.allowed ? setShowBulkUpload(true) : showUpgrade("orders.bulk")))}
                    />
                )}
                {fillTest && <PhoneActionRow icon={<FlaskConical />} label={t("orders.create.fillTestTip")} onClick={pick(fillTest)} />}
                <PhoneActionRow icon={<Eraser />} label={t("phone.newOrder.clear")} disabled={isCreating || !hasTyped} onClick={pick(handleClearFields)} />
                <PhoneActionRow icon={<Trash2 />} danger label={t("phone.newOrder.drop")} hint={hasTyped ? t("phone.newOrder.dropHint") : undefined} disabled={isCreating} onClick={pick(handleCancel)} />
            </div>
        </PhoneActionSheet>
    );
}
