"use client";

import { PHONE_INPUT, PhoneField, PhoneFields } from "@/components/mobile/shell/phone-field";
import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import type { BlockForm } from "@/components/orders/use-block-form";
import type { BlacklistEntry } from "@/hooks/use-order-auxiliary";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface BlockSheetProps {
    open: boolean;
    onClose: () => void;
    mode: "add" | "remove";
    customerName: string;
    customerPhone: string;
    /** Why the number is blocked now. */
    entry?: BlacklistEntry | null;
    form: BlockForm;
}

/** Block a customer, or lift it, on a phone: the reasons are as big as the thumb that picks one. */
export function BlockSheet({ open, onClose, mode, customerName, customerPhone, entry, form }: BlockSheetProps) {
    const { t } = useLanguage();
    const blocks = mode === "add";
    const waitsForReason = blocks && !form.finalReason;
    return (
        <PhoneSheet
            open={open}
            onClose={onClose}
            title={t(blocks ? "orders.blacklist.blockCustomer" : "orders.blacklist.removeTitle")}
            data-testid="phone-block-sheet"
            bodyClassName="space-y-3"
            footer={(
                <div className="px-4 pt-2" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
                    <button
                        type="button"
                        onClick={() => void form.confirm()}
                        disabled={waitsForReason || form.loading}
                        className={cn("min-h-[58px] w-full rounded-[22px] text-[18px] font-extrabold active:scale-[0.99]", waitsForReason ? "bg-foreground/[0.06] text-[var(--foreground-muted)]" : blocks ? "text-white disabled:opacity-60" : "bg-foreground text-background disabled:opacity-60")}
                        style={blocks && !waitsForReason ? { background: PHONE_LOOK.red } : undefined}
                    >
                        {waitsForReason
                            ? t("phone.block.pickReason")
                            : blocks
                                ? t(form.loading ? "orders.blacklist.blocking" : "orders.blacklist.blockCustomer")
                                : t(form.loading ? "orders.blacklist.unblocking" : "orders.blacklist.unblock")}
                    </button>
                </div>
            )}
        >
            <div className="px-1">
                <p dir="auto" className="text-page-side truncate text-[19px] font-bold text-foreground">{customerName}</p>
                <p dir="ltr" className="text-page-side text-[16px] tabular-nums text-[var(--foreground-muted)]">{customerPhone}</p>
            </div>

            {blocks ? (
                <>
                    <div role="radiogroup" aria-label={t("orders.blacklist.reason")} className="grid grid-cols-2 gap-2">
                        {form.reasons.map((preset) => {
                            const on = form.reason === preset;
                            return (
                                <button key={preset} type="button" role="radio" aria-checked={on} onClick={() => form.setReason(preset)} className={cn("min-h-[56px] rounded-[20px] px-3 text-[16px] font-bold leading-tight last:odd:col-span-2 active:scale-[0.98]", on ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground")}>
                                    {preset}
                                </button>
                            );
                        })}
                    </div>
                    <PhoneFields>
                        {form.writesOwn && (
                            <PhoneField htmlFor="block-own-reason" label={t("orders.blacklist.reason")}>
                                <input id="block-own-reason" autoFocus dir="auto" value={form.customReason} onChange={(event) => form.setCustomReason(event.target.value)} autoComplete="off" enterKeyHint="done" className={cn(PHONE_INPUT, "text-page-side")} />
                            </PhoneField>
                        )}
                        <PhoneField htmlFor="block-notes" label={t("orders.blacklist.additionalNotes")}>
                            <textarea id="block-notes" dir="auto" rows={2} value={form.notes} onChange={(event) => form.setNotes(event.target.value)} className={cn(PHONE_INPUT, "text-page-side")} />
                        </PhoneField>
                    </PhoneFields>
                </>
            ) : (
                <>
                    {entry && (
                        <div className="rounded-[24px] bg-foreground/[0.045] px-4 py-3">
                            <p className="text-[13px] font-bold text-[var(--foreground-muted)]">{t("customers.block.blockedFor")}</p>
                            <p dir="auto" className="text-page-side text-[18px] font-bold text-foreground">{entry.reason}</p>
                            {entry.notes && <p dir="auto" className="text-page-side mt-1 text-[16px] text-foreground">{entry.notes}</p>}
                            {entry.added_by && <p className="mt-1 text-[14px] text-[var(--foreground-muted)]">{t("orders.blacklist.addedBy", { name: entry.added_by })}</p>}
                        </div>
                    )}
                    <p className="px-1 text-[16px] leading-relaxed text-foreground">{t("orders.blacklist.unblockConfirm")}</p>
                </>
            )}
        </PhoneSheet>
    );
}
