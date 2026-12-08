"use client";

import { Gift, Package, RefreshCw, Store, Truck, X } from "lucide-react";
import { DialogTitle } from "@scheniders/ui/dialog";
import { DateTimePicker } from "@scheniders/ui/datetime-picker";
import { cn } from "@/lib/utils";
import { SECTION_TONE } from "../order-window/order-window-section";
import { OW_BTN, OW_ICON_BTN } from "../order-window/ui";
import type { CreateOrderModel, OrderType } from "./use-create-order-model";
import { CreateOrderDraftsMenu } from "./create-order-drafts-menu";
import { CreateOrderTestFill } from "./create-order-test-fill";

const TYPES: readonly { type: OrderType; icon: typeof Truck; labelKey: string }[] = [
    { type: "delivery", icon: Truck, labelKey: "orders.create.typeDelivery" },
    { type: "shop", icon: Store, labelKey: "orders.create.typeShop" },
    { type: "take", icon: Gift, labelKey: "orders.create.typeTake" },
];

/** The date picker's trigger dressed as a field of the window; its text stays on one line. */
const DATE_FIELD = "h-9 rounded-xl border-[var(--ow-line)] bg-[var(--card-bg)] hover:bg-[var(--background)] [&>span]:truncate [&>span]:font-sans [&>span]:text-[12.5px] [&>span]:font-medium";

/**
 * Top of the New order window: the title, what kind of order it is (one
 * switch), when it was placed, then the drafts list, «مسح» and the X.
 */
export function CreateOrderWindowHeader({ m, onClose }: { m: CreateOrderModel; onClose: () => void }) {
    const { t, language, orderType, handleOrderTypeChange, customCreatedAt, setCustomCreatedAt, handleClearFields } = m;

    return (
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--card-border)] px-6 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", SECTION_TONE.products)}>
                    <Package className="h-[18px] w-[18px]" />
                </span>
                <DialogTitle className="shrink-0 whitespace-nowrap text-xl font-extrabold text-foreground">{t("orders.create.title")}</DialogTitle>

                <div role="radiogroup" aria-label={t("orders.create.title")} className="flex shrink-0 items-center gap-0.5 rounded-xl bg-[var(--ow-soft)] p-[3px]" data-create-order-type="">
                    {TYPES.map(({ type, icon: Icon, labelKey }) => (
                        <button
                            key={type}
                            type="button"
                            role="radio"
                            aria-checked={orderType === type}
                            onClick={() => handleOrderTypeChange(type)}
                            className={cn(
                                "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition-colors",
                                orderType === type
                                    ? "bg-[var(--card-bg)] text-green-700 shadow-[0_1px_3px_rgba(0,0,0,0.12)] dark:text-green-400"
                                    : "text-muted hover:text-foreground",
                            )}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {t(labelKey)}
                        </button>
                    ))}
                </div>

                <div className="w-[210px] shrink-0">
                    <DateTimePicker
                        value={customCreatedAt}
                        onChange={(iso) => setCustomCreatedAt(iso)}
                        showTime={true}
                        language={language}
                        className={DATE_FIELD}
                    />
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                <CreateOrderTestFill m={m} />
                <CreateOrderDraftsMenu m={m} />
                <button type="button" onClick={handleClearFields} title={t("orders.create.clearAllTip")} className={cn(OW_BTN, "text-muted")}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t("orders.create.clear")}
                </button>
                <button type="button" onClick={onClose} className={cn(OW_ICON_BTN, "border-transparent bg-[var(--ow-soft)]")} aria-label={t("common.close")} title={t("common.close")}>
                    <X className="h-4 w-4" />
                </button>
            </div>
        </header>
    );
}
