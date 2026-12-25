"use client";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Button } from "@scheniders/ui/button";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useOrderActivity } from "@/hooks/use-order-activity";
import { useOrderFieldValue } from "@/hooks/use-order-field-value";
import type { OrderEditConflict } from "@/hooks/use-order-details-form";
import { useActorName } from "@/components/orders/order-history/history-actor";
import { actorKind } from "@/lib/orders/order-activity";
import { HISTORY_FIELD } from "@/lib/orders/edit-merge";
import { orderItemLabel } from "@/lib/orders/item-label";
import type { Order } from "@/types/order";

/**
 * Someone changed the same fields this form changed. Says what the order holds
 * now, what staff typed and who made the newer change (from the order's
 * history, when it is known), and lets staff choose which side stays.
 */
export function OrderEditConflictDialog({ conflict, onKeep, onClose }: {
    conflict: OrderEditConflict;
    onKeep: (side: "theirs" | "mine") => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const fieldValue = useOrderFieldValue();
    const actorName = useActorName();
    const { fresh, updates, fields, left } = conflict;
    const activity = useOrderActivity(fresh.id, fresh.version, true);

    const names = new Set(fields.map((field) => HISTORY_FIELD[field]));
    const edit = [...(activity.data?.events ?? [])]
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .find((event) => event.type === "edit" && event.data.fields.some((change) => names.has(change.f)));

    const read = (field: keyof Order, from: Partial<Order>): string => {
        if (field === "items") return (from.items ?? []).map((item) => `${orderItemLabel(item)} ×${item.quantity}`).join("، ") || t("orders.history.emptyValue");
        const value = from[field];
        return fieldValue(HISTORY_FIELD[field] ?? field, value === null || value === undefined ? null : String(value));
    };

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="md:max-w-lg">
                <DialogHeader>
                    <DialogTitle dir={dir} className="text-start">{t("orders.editConflict.title")}</DialogTitle>
                    <DialogDescription dir={dir} className="text-start">
                        {left
                            ? t("orders.editConflict.left", { status: t(`orders.status.${fresh.status}`) })
                            : edit
                            ? t("orders.editConflict.by", { name: actorName(edit.actor, actorKind(edit.actor)) })
                            : t("orders.editConflict.unknown")}
                    </DialogDescription>
                </DialogHeader>
                <dl dir={dir} className="flex flex-col divide-y divide-(--card-border) rounded-xl border border-(--card-border) text-start text-sm">
                    {fields.map((field) => {
                        const label = HISTORY_FIELD[field];
                        return (
                            <div key={field} data-conflict-field={field} className="px-3 py-2">
                                <dt className="text-xs font-semibold text-muted">{label ? t(`orders.history.field.${label}`) : t("orders.editConflict.otherField")}</dt>
                                {label ? (
                                    <>
                                        <dd><span className="text-muted">{t("orders.editConflict.now")}:</span> <bdi>{read(field, fresh)}</bdi></dd>
                                        {field in updates && <dd><span className="text-muted">{t("orders.editConflict.yours")}:</span> <bdi>{read(field, updates)}</bdi></dd>}
                                    </>
                                ) : <dd>{t("orders.editConflict.changed")}</dd>}
                            </div>
                        );
                    })}
                </dl>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={onClose}>{t("orders.editConflict.back")}</Button>
                    <Button variant="outline" onClick={() => onKeep("theirs")}>{t("orders.editConflict.theirs")}</Button>
                    <Button onClick={() => onKeep("mine")}>{t("orders.editConflict.mine")}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
