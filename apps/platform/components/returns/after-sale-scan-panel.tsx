"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeftRight, PackageX } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { AfterSaleIntakePanel } from "./after-sale-intake-panel";

/**
 * What a scanned refund or replacement order shows instead of the parcel
 * panel: only its own after-sale lines, so the piece is taken in there and the
 * order itself is never rejected. A swap still on the road may come back
 * whole, refused at the door: then a person says so and it is taken in like
 * any refused parcel (`refused`).
 */
export function AfterSaleScanPanel({ order, shared, refused, onAllReceived, onSkip, onOpenOrder }: {
    order: Order;
    /** The scanned number is on another open order too. */
    shared?: boolean;
    /** The ordinary parcel panel, for a swap the customer refused. */
    refused: ReactNode;
    onAllReceived: () => void;
    onSkip: () => void;
    onOpenOrder?: (order: Order) => void;
}) {
    const { t } = useLanguage();
    const [back, setBack] = useState<"piece" | "whole">("piece");
    const mayBeRefused = Boolean(order.is_replacement) && order.status === "in_transit";
    const choice = (value: typeof back, icon: ReactNode, label: string) => (
        <button
            type="button"
            aria-pressed={back === value}
            onClick={() => setBack(value)}
            className={cn("flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold", back === value ? "border-foreground bg-foreground text-background" : "border-(--card-border) text-foreground hover:bg-black/5")}
        >
            {icon}
            {label}
        </button>
    );
    const head = (
        <>
            {shared && <p role="status" className="rounded-lg bg-[var(--pastel-yellow)] px-3 py-2 text-xs font-semibold text-amber-800">{t("intake.afterSale.shared", { id: order.order_id })}</p>}
            {mayBeRefused && (
                <div className="grid grid-cols-2 gap-2">
                    {choice("piece", <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />, t("intake.afterSale.oldPiece"))}
                    {choice("whole", <PackageX className="h-4 w-4" aria-hidden="true" />, t("intake.afterSale.refused"))}
                </div>
            )}
        </>
    );
    if (mayBeRefused && back === "whole") return <div className="flex flex-col gap-3" data-testid="swap-refused">{head}{refused}</div>;
    return (
        <div className="flex flex-col gap-3" data-testid="after-sale-scan">
            {head}
            <div>
                <div className="truncate font-bold">{t("intake.detail.heading", { id: order.order_id, name: order.customer_name })}</div>
                <p className="mt-1 text-xs text-muted">{t("intake.afterSale.scanHint")}</p>
            </div>
            <AfterSaleIntakePanel orderId={order.id} onAllReceived={onAllReceived} onOpenOrder={onOpenOrder ? () => onOpenOrder(order) : undefined} />
            <div className="flex justify-end">
                <button type="button" onClick={onSkip} className="rounded-lg border border-(--card-border) px-3 py-2 text-sm">{t("intake.detail.skip")}</button>
            </div>
        </div>
    );
}
