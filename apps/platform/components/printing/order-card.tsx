"use client";

import { cn } from "@/lib/utils";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { totalPieces } from "@/lib/orders/fold-lines";
import { lineQuantityText, soldBy } from "@scheniders/shared";
import { getQueueFlags, hasBlockingFlag } from "@/lib/dispatch-queue";
import { doorCash, labelReceiptNumber } from "@/lib/dispatch-label";
import { useLanguage } from "@/hooks/use-language";
import { DeskChip as Chip } from "@/components/printing/desk-chip";
import { ShopperRequestChip } from "@/components/orders/card/shopper-request-chip";
import { PrimeDeskLine } from "@/components/printing/prime-desk-line";
import { BoxCount } from "@/components/printing/box-count";
import { orderBoxes } from "@/lib/shipping-labels";
import type { PrimeDeskState } from "@/lib/prime/desk-state";
import type { Order } from "@/lib/supabase";
import type { OrderPack } from "@/lib/packing/order-packs";

interface OrderCardProps {
    order: Order;
    selected: boolean;
    /** The card whose label the preview shows. */
    focused: boolean;
    /** Hide the product line when the group already names the product. */
    showItems: boolean;
    onToggle: () => void;
    onFocus: () => void;
    /** The Prime hand-off line, when the tenant ships through the Prime API. */
    prime?: { state: PrimeDeskState | null; fee: number | null | undefined; onSaved: () => void };
    /** The packing station's result for this order, when it has one. */
    pack?: OrderPack;
    /** After the box count is saved: the desk reads the order again. */
    onBoxesSaved?: () => void;
}

const amountFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** One order in the desk grid: who, where, what, and the cash at the door. */
export function OrderCard({ order, selected, focused, showItems, onToggle, onFocus, prime, pack, onBoxesSaved }: OrderCardProps) {
    const { t } = useLanguage();
    const flags = getQueueFlags(order);
    const blocked = hasBlockingFlag(flags);
    const cash = doorCash(order);
    const lines = mergeOrderItems(order.items);
    const items = lines
        .map((item) => (soldBy(item) ? `${item.name} ${lineQuantityText(item)}` : item.quantity > 1 ? `${item.name} ×${item.quantity}` : item.name))
        .join("، ");
    const pieces = totalPieces(lines);
    // What the packer must not miss: a gift to wrap, an open box to take from the open-box shelf.
    const giftWrap = lines.some((item) => item.gift_wrap);
    const openBox = lines.some((item) => item.is_open_box);

    return (
        <div
            onClick={onFocus}
            className={cn(
                "flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border bg-[var(--card-bg)] p-3 transition-colors",
                focused ? "border-[var(--foreground)] ring-1 ring-[var(--foreground)]" : "border-[var(--card-border)] hover:border-[var(--foreground-muted)]",
                selected && !focused && "bg-[var(--background)]",
                blocked && "opacity-60"
            )}
        >
            <div className="flex items-center gap-2">
                <input
                    type="checkbox"
                    checked={selected}
                    disabled={blocked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={onToggle}
                    aria-label={order.customer_name}
                    className="h-4 w-4 shrink-0 cursor-pointer rounded accent-[var(--foreground)] disabled:cursor-not-allowed"
                />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{order.customer_name}</p>
                <p className={cn("shrink-0 font-mono text-sm font-semibold tabular-nums", cash.direction === "pay" ? "text-rose-700 dark:text-rose-300" : "text-foreground")}>
                    {cash.direction === "pay" ? "−" : ""}
                    {amountFormat.format(cash.amount)}
                </p>
            </div>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                <span className="shrink-0 font-mono tabular-nums">{labelReceiptNumber(order.order_id)}</span>
                <span aria-hidden>·</span>
                <span className="truncate">{order.city || t("printing.flagNoAddress")}</span>
            </p>
            {(showItems || pieces > 1) && (
                <p className="truncate text-xs text-foreground">{showItems ? items : t("printing.cardPieces", { count: pieces })}</p>
            )}
            {(blocked || flags.reprint || flags.scheduledLater || cash.direction !== "collect" || giftWrap || openBox || pack || order.shopper_request) && (
                <div className="flex flex-wrap gap-1">
                    <ShopperRequestChip request={order.shopper_request} />
                    {pack?.state === "packed" && <Chip tone="good">{t("packing.chip.packed")}</Chip>}
                    {pack?.state === "cannot" && <Chip tone="warn">{t("packing.chip.cannot")}{pack.reason ? ` · ${t(`packing.reason.${pack.reason}`)}` : ""}</Chip>}
                    {giftWrap && <Chip tone="info">{t("packing.chip.giftWrap")}</Chip>}
                    {openBox && <Chip tone="warn">{t("packing.chip.openBox")}</Chip>}
                    {flags.missingPhone && <Chip tone="bad">{t("printing.flagNoPhone")}</Chip>}
                    {flags.missingAddress && <Chip tone="bad">{t("printing.flagNoAddress")}</Chip>}
                    {flags.reprint && <Chip tone="warn">{t("printing.flagPrinted", { count: order.print_count ?? 1 })}</Chip>}
                    {flags.scheduledLater && <Chip tone="mute">{t("printing.flagLater")}</Chip>}
                    {cash.direction === "pay" && <Chip tone="bad">{t("printing.cashPay")}</Chip>}
                    {cash.direction === "prepaid" && <Chip tone="mute">{t("printing.cashPrepaid")}</Chip>}
                </div>
            )}
            {/* Orders of more than one piece can go out in several boxes; a refund sends nothing. */}
            {onBoxesSaved && !order.is_return && (pieces > 1 || orderBoxes(order) > 1) && <BoxCount order={order} onSaved={onBoxesSaved} />}
            {prime && <PrimeDeskLine order={order} state={prime.state} fee={prime.fee} onSaved={prime.onSaved} />}
        </div>
    );
}
