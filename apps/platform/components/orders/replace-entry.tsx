"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight } from "lucide-react";
import type { Order } from "@/types/order";
import { createAfterSaleOrderAction, type AfterSaleInput, type AfterSaleResult } from "@/app/actions/after-sale";
import { orderWriteErrorMessage } from "@/lib/order-status-guard";
import { saveOnce } from "@/lib/save-once";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { orderKeys } from "@/hooks/use-orders-query";
import { refundSheetKeys, useRefundSheetData } from "@/hooks/use-refund-sheet-data";
import { toast } from "@/hooks/use-toast";
import { getBaseOrderId } from "@/lib/utils";
import type { ExchangeDetails } from "@scheniders/shared/order-page-schemas";
import { AFTER_SALE_BLOCK_TEXT } from "./swap-money";
import { ReplaceSheet, type ReplacementRequest, type ReplacementStart } from "./replace-sheet";
import { freshAccessToken } from "@/lib/authed-fetch";

/**
 * The Replace button in order details and the sheet it opens. It shares the
 * refund sheet's line data, so an item already refunded or replaced cannot
 * be swapped again.
 */
export function ReplaceEntry({
    order,
    label,
    className,
    wanted,
    onCreated,
}: {
    order: Order;
    /** The button's words; «استبدال» without it. */
    label?: string;
    /** Another look for the button. */
    className?: string;
    /** The swap the shopper asked for on their order page: the sheet opens filled with it. */
    wanted?: { back: ExchangeDetails["back"]; want: ExchangeDetails["want"] };
    onCreated?: (replacementOrderId: string) => Promise<void> | void;
}) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const [open, setOpen] = useState(false);
    const { data, error } = useRefundSheetData(order, true);

    const nothingLeft = !!data && data.lines.every((l) => l.remainingQuantity === 0);

    const initial = useMemo((): ReplacementStart | undefined => {
        if (!wanted) return undefined;
        const items: { product_id?: string; variant_id?: string | null }[] = Array.isArray(order.items) ? order.items : [];
        const line = items.findIndex((i) => i.product_id === wanted.back.product_id && (i.variant_id ?? null) === wanted.back.variant_id);
        const { want } = wanted;
        return {
            line: line >= 0 ? line : null,
            out: { productId: want.product_id, variantId: want.variant_id, variantName: want.variant_name, name: want.name, price: want.price, quantity: 1 },
        };
    }, [order.items, wanted]);

    const submit = async (request: ReplacementRequest) => {
        const input: AfterSaleInput = {
            kind: "replacement",
            originalOrderId: order.id,
            lines: request.lines.map((l) => ({ originalLine: l.index, qty: l.quantity })),
            outLines: request.outItems.map((i) => ({ productId: i.productId, variantId: i.variantId, qty: i.quantity })),
            chargeFee: request.chargeFee,
            notes: request.note || null,
            amount: request.amount,
        };
        // On a lost answer the same refund or replacement is asked for again,
        // and the server returns the one it already made.
        const result = await saveOnce(
            "after-sale",
            input,
            async (requestId) => createAfterSaleOrderAction({ ...input, requestId }, await freshAccessToken()),
            (saved) => saved.success,
        ).catch((err: unknown): AfterSaleResult => ({ success: false, error: orderWriteErrorMessage(err, t) }));
        if (!result.success) return { success: false, error: result.error };

        await Promise.all([
            queryClient.invalidateQueries({ queryKey: refundSheetKeys.forOrder(tenantId, order.id) }),
            queryClient.invalidateQueries({ queryKey: ["linked-after-sale"] }),
            queryClient.invalidateQueries({ queryKey: orderKeys.lists() }),
        ]);
        toast.success(t("replace.created", { id: result.orderNumber }), t("replace.createdDesc"));
        setOpen(false);
        await onCreated?.(result.orderId);
        return { success: true };
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                disabled={!data || nothingLeft || !!data.blocked}
                title={error ? t("replace.error") : data?.blocked ? t(AFTER_SALE_BLOCK_TEXT[data.blocked]) : undefined}
                className={className ?? "flex h-8 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 text-xs font-medium text-violet-700 transition-all hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300"}
            >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                {label ?? t("orderDetail.replace")}
            </button>
            {data && (
                <ReplaceSheet
                    open={open}
                    onClose={() => setOpen(false)}
                    orderNumber={getBaseOrderId(order.order_id)}
                    lines={data.lines}
                    swap={data.swap}
                    defaultFee={data.defaultPickupFee}
                    onSubmit={submit}
                    initial={initial}
                />
            )}
        </>
    );
}
