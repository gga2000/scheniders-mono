"use client";

import { Gift, Package, RefreshCw, Store, Truck, X } from "lucide-react";
import { DialogTitle } from "@scheniders/ui/dialog";
import { cn } from "@/lib/utils";
import { SECTION_TONE } from "../order-window/order-window-section";
import { OW_BTN, OW_ICON_BTN } from "../order-window/ui";
import type { CreateOrderModel, OrderType } from "./use-create-order-model";
import { useRoomForWords } from "./use-room-for-words";
import { CreateOrderBasketsMenu } from "./create-order-baskets-menu";
import { CreateOrderDraftsMenu } from "./create-order-drafts-menu";
import { CreateOrderTestFill } from "./create-order-test-fill";
import { CreateOrderDateField } from "./create-order-date-field";
import { CreateOrderWindowFill } from "./create-order-window-fill";

const TYPES: readonly { type: OrderType; icon: typeof Truck; labelKey: string }[] = [
    { type: "delivery", icon: Truck, labelKey: "orders.create.typeDelivery" },
    { type: "shop", icon: Store, labelKey: "orders.create.typeShop" },
    { type: "take", icon: Gift, labelKey: "orders.create.typeTake" },
];

/**
 * Top of the New order window: the title, what kind of order it is (one
 * switch), when it was placed; then the ways to fill it without typing
 * (voice, screenshot, many at once), the drafts list, the baskets list,
 * «مسح» and the X. One row on a computer; an iPad held upright takes two.
 */
export function CreateOrderWindowHeader({ m, onClose }: { m: CreateOrderModel; onClose: () => void }) {
    const { t, language, orderType, handleOrderTypeChange, customCreatedAt, setCustomCreatedAt, handleClearFields, voiceRecorder } = m;
    const { header, strip } = useRoomForWords();

    return (
        <header ref={header} className="group/head flex data-[room=lines]:flex-wrap shrink-0 items-center gap-2 border-b border-[var(--card-border)] px-6 py-3.5 max-[960px]:flex-wrap">
            <div className="flex shrink-0 items-center gap-2">
                <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", SECTION_TONE.products)}>
                    <Package className="h-[18px] w-[18px]" />
                </span>
                <DialogTitle className="shrink-0 whitespace-nowrap text-xl font-extrabold text-foreground">{t("orders.create.title")}</DialogTitle>

                <div role="radiogroup" aria-label={t("orders.create.title")} className="flex shrink-0 items-center gap-0.5 rounded-xl bg-[var(--ow-soft)] p-[3px] [--pick-bg:var(--card-bg)] [--pick-radius:10px] [--pick-shadow:0_1px_3px_rgba(0,0,0,0.12)]" data-create-order-type="" data-slide-pick="">
                    {TYPES.map(({ type, icon: Icon, labelKey }) => (
                        <button
                            key={type}
                            type="button"
                            role="radio"
                            aria-checked={orderType === type}
                            onClick={() => handleOrderTypeChange(type)}
                            className={cn(
                                "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-semibold transition-colors",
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
            </div>

            {/* A line of its own where the window is too narrow for one (an iPad held upright). */}
            <div ref={strip} className="flex min-w-0 flex-1 items-center gap-2 group-data-[room=tight]/head:gap-1.5 max-[960px]:order-1 max-[960px]:basis-full group-data-[room=lines]/head:order-1 group-data-[room=lines]/head:basis-full">
                <CreateOrderDateField value={customCreatedAt} onChange={setCustomCreatedAt} t={t} language={language} />
                <span className="flex-1" />
                {orderType !== "take" && <CreateOrderWindowFill m={m} />}
                <CreateOrderTestFill m={m} />
                {/* A voice order being said shows its length and its stop, and needs their room. */}
                {!voiceRecorder.recording && (
                    <>
                        <CreateOrderDraftsMenu m={m} />
                        <CreateOrderBasketsMenu m={m} />
                    </>
                )}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2">
                <button type="button" onClick={handleClearFields} title={t("orders.create.clearAllTip")} className={cn(OW_BTN, "text-muted")}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span className="group-data-[room=tight]/head:hidden group-data-[room=icons]/head:hidden">{t("orders.create.clear")}</span>
                </button>
                <button type="button" onClick={onClose} className={cn(OW_ICON_BTN, "border-transparent bg-[var(--ow-soft)]")} aria-label={t("common.close")} title={t("common.close")}>
                    <X className="h-4 w-4" />
                </button>
            </div>
        </header>
    );
}
