"use client";

import { useState } from "react";
import { Minus, Plus, ShieldCheck, Undo2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { formatIqdNumber } from "@scheniders/shared";
import type { TillRefundInput } from "@/app/actions/till";
import { useLanguage } from "@/hooks/use-language";
import { useRefundSheetData } from "@/hooks/use-refund-sheet-data";
import type { TillMember } from "@/hooks/use-shops";
import { useTillRefund, type TillHistorySale, type TillRefundRule } from "@/hooks/use-till";
import { toast } from "@/hooks/use-toast";
import { previewRefund } from "@/lib/refunds/refund-math";
import { refundPinReason } from "@/lib/till/refund";
import { cn } from "@/lib/utils";
import { INK_BUTTON } from "./till-colors";
import { TillManagerDialog } from "./till-manager-dialog";

interface Props {
    sessionId: string;
    sale: TillHistorySale;
    /** What this cashier may do, and when a manager's PIN is needed. */
    rule: TillRefundRule;
    /** Managers with a PIN who can allow it on this till. */
    managers: TillMember[];
    onLocked: () => void;
    onClose: () => void;
}

const CONDITIONS = ["sealed", "opened_usable", "damaged"] as const satisfies readonly TillRefundInput["condition"][];

/** Cash back for pieces of one past sale. The server prices the pieces again and has the last word on the PIN. */
export function TillRefundDialog({ sessionId, sale, rule, managers, onLocked, onClose }: Props) {
    const { t } = useLanguage();
    const refund = useTillRefund();
    const state = useRefundSheetData(
        {
            id: sale.id,
            items: sale.items.map((i) => ({ name: i.name, variant_name: i.variant_name ?? undefined, quantity: i.quantity, price: i.price })),
            price: sale.total,
            is_replacement: false,
            original_order_id: undefined,
        },
        true,
    );
    const [picked, setPicked] = useState<Record<number, number>>({});
    const [condition, setCondition] = useState<TillRefundInput["condition"] | null>(null);
    const [reason, setReason] = useState("");
    const [askManager, setAskManager] = useState(false);
    // The rule may have changed since it was read: then the server asks for the
    // PIN, and says what it priced these pieces at (the OK must cover that).
    const [serverAsked, setServerAsked] = useState<{ pieces: string; amount: number | null } | null>(null);

    const lines = state.data?.lines ?? [];
    const preview = previewRefund(lines, Object.entries(picked).map(([index, quantity]) => ({ index: Number(index), quantity })), 0);
    const pieces = JSON.stringify(preview.lines.map((l) => [l.index, l.quantity]));
    const amount = (serverAsked?.pieces === pieces ? serverAsked.amount : null) ?? preview.customerReceives;
    const pinReason = refundPinReason(rule, sale.created_at) ?? (serverAsked ? "always" : null);
    const ready = preview.lines.length > 0 && condition !== null && !refund.isPending;
    const nothingLeft = state.isSuccess && lines.every((l) => l.remainingQuantity === 0);

    const save = (approvalId: string | null) => {
        if (condition === null) return;
        refund.mutate(
            {
                sessionId,
                orderId: sale.id,
                lines: preview.lines.map((l) => ({ index: l.index, quantity: l.quantity })),
                left: preview.lines.map((l) => lines.find((line) => line.index === l.index)?.remainingQuantity ?? 0),
                condition,
                reason: reason.trim() || null,
                approvalId,
            },
            {
                onSuccess: (r) => {
                    if (r.success) {
                        toast({
                            title: t("till.refund.saved", { amount: formatIqdNumber(r.amount) }),
                            description: t("till.refund.savedBody", { order: r.orderNumber }),
                            variant: "success",
                        });
                        onClose();
                        return;
                    }
                    if (r.error === "locked") return onLocked();
                    if (r.error === "needs_manager") {
                        setServerAsked({ pieces, amount: r.amount ?? null });
                        setAskManager(true);
                        return;
                    }
                    toast({ title: t(`till.refund.error.${r.error}`), variant: "error" });
                },
                onError: () => toast({ title: t("till.refund.error.failed"), variant: "error" }),
            },
        );
    };

    return (
        <>
            {/* The PIN pad replaces this dialog while it is open, like the pay-out's. */}
            <Dialog open={!askManager} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className="till-screen flex max-h-[90vh] flex-col md:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-left">
                            <Undo2 className="h-5 w-5" aria-hidden="true" />
                            <bdi>{t("till.refund.title", { order: `#${sale.order_id}` })}</bdi>
                        </DialogTitle>
                        <DialogDescription className="text-left" dir="auto">
                            {t("till.refund.subtitle")}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-1 py-2">
                        {state.isPending ? (
                            <div className="h-32 animate-pulse rounded-2xl bg-[var(--card-border)]/40" aria-busy="true" />
                        ) : state.isError ? (
                            <p className="py-8 text-center text-sm text-muted" dir="auto">{t("till.refund.loadFailed")}</p>
                        ) : nothingLeft ? (
                            <p className="py-8 text-center text-sm text-muted" dir="auto">{t("till.refund.nothingLeft")}</p>
                        ) : (
                            <>
                                <section className="flex flex-col gap-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("till.refund.pieces")}</p>
                                    <ul className="flex flex-col divide-y divide-[var(--card-border)] rounded-2xl border border-[var(--card-border)] px-3">
                                        {lines.map((line) => {
                                            const count = Math.min(picked[line.index] ?? 0, line.remainingQuantity);
                                            const set = (n: number) => setPicked((all) => ({ ...all, [line.index]: n }));
                                            return (
                                                <li key={line.index} className="flex items-center gap-3 py-3">
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-left text-sm font-semibold text-foreground" dir="auto">{line.name}</span>
                                                        <span className="block text-left text-xs text-muted" dir="auto">
                                                            {line.remainingQuantity === 0 ? t("till.refund.allBack") : t("till.refund.left", { n: line.remainingQuantity })}
                                                        </span>
                                                    </span>
                                                    {line.remainingQuantity > 0 && (
                                                        <span className="flex shrink-0 items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => set(count - 1)}
                                                                disabled={count === 0}
                                                                aria-label={t("till.refund.less", { name: line.name })}
                                                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--card-border)] text-foreground disabled:opacity-40"
                                                            >
                                                                <Minus className="h-4 w-4" aria-hidden="true" />
                                                            </button>
                                                            <span className="w-9 text-center text-lg font-bold tabular-nums text-foreground">{count}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => set(count + 1)}
                                                                disabled={count === line.remainingQuantity}
                                                                aria-label={t("till.refund.more", { name: line.name })}
                                                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--card-border)] text-foreground disabled:opacity-40"
                                                            >
                                                                <Plus className="h-4 w-4" aria-hidden="true" />
                                                            </button>
                                                        </span>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>

                                <section className="flex flex-col gap-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("till.refund.condition")}</p>
                                    <div className="grid grid-cols-3 gap-2">
                                        {CONDITIONS.map((c) => (
                                            <button
                                                key={c}
                                                type="button"
                                                onClick={() => setCondition(c)}
                                                aria-pressed={condition === c}
                                                className={cn(
                                                    "h-12 rounded-2xl border text-sm font-semibold",
                                                    condition === c ? `border-transparent ${INK_BUTTON}` : "border-[var(--card-border)] text-foreground",
                                                )}
                                            >
                                                {t(`till.refund.condition.${c}`)}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="min-h-5 text-left text-sm text-muted" dir="auto">
                                        {condition && t(`till.refund.condition.${condition}.hint`)}
                                    </p>
                                    <input
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value.slice(0, 200))}
                                        placeholder={t("till.refund.reason")}
                                        aria-label={t("till.refund.reason")}
                                        className="h-12 rounded-2xl border border-stone-400 bg-transparent px-4 text-sm text-foreground outline-none focus:border-[var(--ink)] dark:border-white/25"
                                        dir="auto"
                                    />
                                </section>

                                {pinReason && (
                                    <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-300">
                                        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span className="text-left" dir="auto">{t(pinReason === "late" ? "till.refund.late" : "till.refund.needsPin")}</span>
                                    </p>
                                )}
                            </>
                        )}
                    </div>

                    {state.isSuccess && !nothingLeft && (
                        <button
                            type="button"
                            onClick={() => (pinReason ? setAskManager(true) : save(null))}
                            disabled={!ready}
                            className={cn("h-14 w-full shrink-0 rounded-2xl text-base font-bold", INK_BUTTON, "disabled:bg-[var(--card-border)] disabled:text-foreground/70 dark:disabled:bg-white/10 dark:disabled:text-white/70")}
                        >
                            <bdi>
                                {refund.isPending
                                    ? t("till.refund.saving")
                                    : t(pinReason ? "till.refund.giveWithPin" : "till.refund.give", { amount: formatIqdNumber(amount) })}
                            </bdi>
                        </button>
                    )}
                </DialogContent>
            </Dialog>
            {askManager && (
                <TillManagerDialog
                    sessionId={sessionId}
                    managers={managers}
                    reason={t("till.refund.askReason", { amount: formatIqdNumber(amount) })}
                    maxOff={amount}
                    purpose="refund"
                    onApproved={(ok) => {
                        setAskManager(false);
                        save(ok.id);
                    }}
                    onClose={() => setAskManager(false)}
                />
            )}
        </>
    );
}
