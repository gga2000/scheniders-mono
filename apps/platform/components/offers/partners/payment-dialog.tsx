"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { useRecordPartnerPayment } from "@/hooks/use-offer-codes";
import { toast } from "@/hooks/use-toast";
import { baghdadDay } from "@/lib/offers/offer-dates";
import type { Partner } from "@/lib/offers/offer-codes";
import { cn } from "@/lib/utils";
import { Labelled, NumberField } from "../codes/code-fields";
import { SOLID_BTN, WINE } from "../offers-subpage";
import { FIELD, QUIET_BTN } from "../offers-ui";
import { MoneyFigure } from "../results/money-figure";

/** Money handed to a partner: how much, which day. It is an expense too. */
export function PaymentDialog({ partner, owed, onClose }: { partner: Partner; owed: number; onClose: () => void }) {
    const { t } = useLanguage();
    const record = useRecordPartnerPayment();
    // One id per form: a second tap never records a second payment.
    const [id] = useState(() => crypto.randomUUID());
    const [today] = useState(() => baghdadDay(Date.now()));
    const [amount, setAmount] = useState<number | null>(owed > 0 ? owed : null);
    const [paidOn, setPaidOn] = useState(today);
    const [note, setNote] = useState("");
    const save = () => {
        if (amount === null) return;
        record.mutate(
            { id, partnerId: partner.id, amount, paidOn, note },
            {
                onSuccess: () => {
                    toast({ title: t("offers.pt.p.saved"), variant: "success" });
                    onClose();
                },
                onError: () => toast({ title: t("offers.cd.saveFailed"), variant: "error" }),
            },
        );
    };
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-lg" data-testid="offer-payment-dialog">
                <DialogHeader>
                    <DialogTitle>{t("offers.pt.p.title", { name: partner.name })}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {t("offers.pt.p.expense")}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-5">
                    <div className={cn("flex items-end justify-between gap-4 rounded-[20px] p-4", WINE)}>
                        <span className="flex flex-col gap-2">
                            <span className="text-left text-sm font-bold">{t(owed < 0 ? "offers.pt.ahead" : "offers.pt.owed")}</span>
                            <MoneyFigure amount={Math.abs(owed)} plain className="text-[30px] font-black leading-none" />
                        </span>
                        {owed > 0 && amount !== owed && (
                            <button type="button" onClick={() => setAmount(owed)} className="rounded-xl border border-white/50 px-3 py-2 text-sm font-bold">
                                {t("offers.pt.p.all")}
                            </button>
                        )}
                    </div>
                    <Labelled label={t("offers.pt.p.amount")} hint={amount !== null && amount > Math.max(0, owed) ? t("offers.pt.p.more") : undefined}>
                        <NumberField value={amount} onChange={(v) => setAmount(v === null ? null : Math.min(v, 1_000_000_000))} unit={t("offers.bo.iqd")} testId="offer-payment-amount" />
                    </Labelled>
                    <div className="grid grid-cols-2 gap-3">
                        <Labelled label={t("offers.pt.p.day")}>
                            <input type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={FIELD} />
                        </Labelled>
                        <Labelled label={t("offers.pt.p.note")}>
                            <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t("offers.pt.p.noteHint")} className={FIELD} dir="auto" />
                        </Labelled>
                    </div>
                </div>
                <DialogFooter className="mt-4 gap-2">
                    <button type="button" onClick={onClose} className={QUIET_BTN}>
                        {t("offers.cd.n.cancel")}
                    </button>
                    <button type="button" onClick={save} disabled={amount === null || !paidOn || paidOn > today || record.isPending} className={SOLID_BTN} data-testid="offer-payment-save">
                        {t("offers.pt.p.save")}
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
