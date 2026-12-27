"use client";

import { Check } from "lucide-react";
import type { CreateOrderModel, OrderType } from "@/components/orders/create-order/use-create-order-model";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { ORDER_TYPES } from "./order-types";

/** Delivered, sold in the shop, or stock taken without a sale: each says what it means before it is picked. */
export function NewOrderTypeSheet({ m, open, onClose }: { m: CreateOrderModel; open: boolean; onClose: () => void }) {
    const { t, orderType, handleOrderTypeChange } = m;
    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("phone.newOrder.type")} data-testid="phone-order-types">
            <div className="space-y-1">
                {(Object.keys(ORDER_TYPES) as OrderType[]).map((type) => {
                    const { icon: Icon, labelKey, hintKey } = ORDER_TYPES[type];
                    const on = type === orderType;
                    return (
                        <PhoneActionRow
                            key={type}
                            icon={<Icon />}
                            tile={on ? "bg-foreground text-background" : undefined}
                            label={t(labelKey)}
                            hint={t(hintKey)}
                            selected={on}
                            trailing={on && <Check className="me-1 h-5 w-5 shrink-0 text-foreground" aria-hidden="true" />}
                            onClick={() => { onClose(); handleOrderTypeChange(type); }}
                        />
                    );
                })}
            </div>
        </PhoneActionSheet>
    );
}
