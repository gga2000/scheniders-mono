"use client";

import { useMemo, useState } from "react";
import { ChevronDown, MessageCircleQuestion } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useOrderReasons } from "@/hooks/use-order-reasons";
import { usePermission } from "@/hooks/use-permission";
import type { RefundOrderRow } from "@/hooks/use-refund-analytics";
import { useUpdateOrderMutation } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import { ReturnReasonPicker } from "@/components/returns/return-reason-picker";
import { isFallbackReason } from "@/lib/order-reasons";
import { orderWriteErrorMessage } from "@/lib/order-status-guard";
import { PERMISSIONS } from "@/lib/permissions";
import { Money, formatWhole } from "../money";

/**
 * «13 returns without a reason», and under it each of them with the shop's own
 * refund reasons to pick from. A pick is saved on the spot, and the row leaves
 * the list once the page has read it back.
 */
export function MissingReasons({ rows }: { rows: readonly RefundOrderRow[] }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { can } = usePermission();
    const canWrite = can(PERMISSIONS.EDIT_ORDERS);
    const [open, setOpen] = useState(false);
    const { reasons } = useOrderReasons("refund", { enabledOnly: true, enabled: open });
    // «سبب آخر» needs a note, which this list has no room for: it is written on the order itself.
    const options = useMemo(() => reasons.filter((r) => !r.requires_note).map((r) => r.label_ar), [reasons]);
    // The write alone: Finances does not mount the order book.
    const { mutateAsync: updateOrder } = useUpdateOrderMutation();
    const queryClient = useQueryClient();
    /** What was picked per order while it is being saved. */
    const [saving, setSaving] = useState<Record<string, string>>({});

    const save = async (orderId: string, label: string) => {
        const reason = reasons.find((r) => r.label_ar === label);
        if (!reason || saving[orderId]) return;
        setSaving((s) => ({ ...s, [orderId]: label }));
        try {
            await updateOrder({
                orderId,
                updates: { rejection_reason: label, ...(isFallbackReason(reason) ? {} : { reason_id: reason.id }) },
            });
            await queryClient.invalidateQueries({ queryKey: ["finance-orders"] });
        } catch (error) {
            // The row stays, unpicked, to be tried again.
            toast.error(orderWriteErrorMessage(error, t));
        } finally {
            setSaving((s) => Object.fromEntries(Object.entries(s).filter(([id]) => id !== orderId)));
        }
    };

    return (
        <section className="rounded-2xl border border-amber-500/30 bg-[var(--card-bg)]" data-testid="missing-reasons">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 lg:px-6">
                <div className="flex min-w-0 items-center gap-3">
                    <MessageCircleQuestion className="size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <p className="text-left text-[14px] text-foreground" dir={dir}>
                        <span className="font-semibold">{t("fin.ret.missing", { n: formatWhole(rows.length), count: rows.length })}</span>{" "}
                        <span className="text-muted">{t("fin.ret.missing.why")}</span>
                    </p>
                </div>
                {canWrite && (
                    <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpen((v) => !v)}
                        className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] px-3.5 py-2 text-[13px] font-semibold text-foreground transition-colors hover:border-stone-400"
                    >
                        {t(open ? "fin.ret.missing.close" : "fin.ret.missing.write")}
                        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
                    </button>
                )}
            </div>
            {open && (
                <ul className="max-h-[420px] divide-y divide-[var(--card-border)]/60 overflow-y-auto border-t border-[var(--card-border)] px-5 lg:px-6">
                    {rows.map((row) => (
                        <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(180px,260px)] items-center gap-4 py-2.5 max-md:grid-cols-[minmax(0,1fr)_auto]">
                            <div className="min-w-0">
                                <div className="truncate text-[14px] font-medium text-foreground"><bdi>{row.customer_name}</bdi></div>
                                <div className="text-[12px] tabular-nums text-muted"><bdi dir="ltr">#{row.order_id}</bdi></div>
                            </div>
                            <Money value={row.price} className="text-[14px] font-semibold text-foreground" />
                            <div className={cn("max-md:col-span-2", saving[row.id] && "pointer-events-none opacity-60")} aria-busy={Boolean(saving[row.id])}>
                                <ReturnReasonPicker value={saving[row.id] ?? ""} onChange={(label) => void save(row.id, label)} options={options} label={t("fin.ret.missing.pickFor", { name: row.customer_name })} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
