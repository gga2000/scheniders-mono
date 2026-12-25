"use client";

import { useState } from "react";
import { Undo2, X } from "lucide-react";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { usePartnerStatement, useVoidPartnerPayment } from "@/hooks/use-offer-codes";
import { toast } from "@/hooks/use-toast";
import { baghdadDay } from "@/lib/offers/builder-model";
import { statementText, type Balance, type Partner, type PartnerPayment } from "@/lib/offers/offer-codes";
import { cn, formatIQD } from "@/lib/utils";
import { CopyButton } from "../codes/copy-button";
import { CARD, DANGER_BTN, ICON_BTN, Pill, QUIET_BTN } from "../offers-ui";
import { LoadFailed, WINE } from "../offers-subpage";
import { MoneyFigure } from "../results/money-figure";
import { OUTCOME_LOOK } from "../results/outcome-look";
import { PartnerFace } from "./platform-mark";

/** Orders the statement shows before the merchant asks for the rest. */
const ORDERS_FIRST = 50;

/** One partner's account: what is left, their orders with the commission of
 *  each, and every payment. */
export function StatementDrawer({ partner, balance, canEdit, onPay, onClose }: { partner: Partner; balance: Balance; canEdit: boolean; onPay: () => void; onClose: () => void }) {
    const { t } = useLanguage();
    const statement = usePartnerStatement(partner.id);
    const takeBack = useVoidPartnerPayment();
    const [asking, setAsking] = useState<PartnerPayment | null>(null);
    const [all, setAll] = useState(false);
    const orders = statement.data?.orders ?? [];
    const more = all ? 0 : Math.max(0, orders.length - ORDERS_FIRST);
    const payments = statement.data?.payments ?? [];

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent
                className="bottom-4 right-4 top-4 w-[min(600px,calc(100vw-2rem))] rounded-[24px] border border-[var(--card-border)] bg-[var(--background)] shadow-2xl"
                overlayClassName="bg-black/25"
                data-testid="offer-statement"
            >
                <header className="flex items-center gap-4 border-b border-[var(--card-border)] bg-[var(--card-bg)] p-5">
                    <PartnerFace name={partner.name} platform={partner.platform} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <DialogTitle className="truncate text-left text-lg font-black text-foreground" dir="auto">
                            {partner.name}
                        </DialogTitle>
                        <DialogDescription className="text-left text-xs font-semibold text-muted">{t("offers.pt.statement")}</DialogDescription>
                    </div>
                    {statement.data && <CopyButton wide className="h-10 px-3" text={() => statementText(t, partner, balance, orders, formatIQD, baghdadDay)} label={t("offers.pt.s.copy")} testId="offer-statement-copy" />}
                    <button type="button" onClick={onClose} aria-label={t("offers.res.d.close")} className={ICON_BTN}>
                        <X className="h-4 w-4" />
                    </button>
                </header>
                <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
                    <div className={cn("flex flex-col gap-5 rounded-[24px] p-5", WINE)}>
                        <div className="flex items-end justify-between gap-4">
                            <span className="flex flex-col gap-2">
                                <span className="text-left text-sm font-bold">{t(balance.owed < 0 ? "offers.pt.ahead" : "offers.pt.owed")}</span>
                                <MoneyFigure amount={Math.abs(balance.owed)} plain className="text-[36px] font-black leading-none tracking-[-0.03em]" />
                            </span>
                            {canEdit && (
                                <button type="button" onClick={onPay} className="h-11 rounded-2xl bg-white px-4 text-sm font-bold text-[#6A2A35]">
                                    {t("offers.pt.pay")}
                                </button>
                            )}
                        </div>
                        <dl className="grid grid-cols-3 gap-3 border-t border-white/25 pt-4 text-sm">
                            {(
                                [
                                    ["earned", balance.earned],
                                    ["paid", balance.paid],
                                    ["f.waiting", balance.waiting],
                                ] as const
                            ).map(([key, n]) => (
                                <div key={key} className="flex flex-col gap-1">
                                    <dt className="text-left text-xs font-semibold text-white/80">{t(`offers.pt.${key}`)}</dt>
                                    <dd>
                                        <MoneyFigure amount={n} plain className="text-lg font-black" />
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                    {statement.isError ? (
                        <LoadFailed onRetry={() => void statement.refetch()} />
                    ) : statement.isPending ? (
                        <div className={cn(CARD, "h-64 animate-pulse")} />
                    ) : (
                        <>
                            <section className={cn(CARD, "flex flex-col p-2")}>
                                <h3 className="px-3 pb-2 pt-3 text-left text-sm font-black text-foreground">{t("offers.pt.s.orders")}</h3>
                                {orders.length === 0 && <p className="p-3 text-left text-sm text-muted">{t("offers.pt.s.none")}</p>}
                                {orders.slice(0, orders.length - more).map((o) => {
                                    const look = OUTCOME_LOOK[o.outcome];
                                    const Icon = look.icon;
                                    return (
                                        <div key={o.order_id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm" data-testid="offer-statement-order">
                                            <Icon className={cn("h-4 w-4 shrink-0", look.ink)} aria-label={t(`offers.res.o.${o.outcome}`)} />
                                            <span className="w-28 truncate text-left font-bold tabular-nums text-foreground">{o.order_no ?? "—"}</span>
                                            <span className="flex-1 text-left text-xs text-muted tabular-nums">{baghdadDay(o.placed_at)}</span>
                                            {o.own_order && <Pill>{t("offers.pt.s.own")}</Pill>}
                                            <MoneyFigure amount={o.commission} className={cn("font-black", o.outcome === "delivered" ? "text-foreground" : "text-muted", (o.outcome === "returned" || o.outcome === "cancelled") && "line-through")} />
                                        </div>
                                    );
                                })}
                                {more > 0 && (
                                    <button type="button" onClick={() => setAll(true)} className={cn(QUIET_BTN, "m-2 h-10")} data-testid="offer-statement-more">
                                        {t("offers.pt.s.more", { n: more })}
                                    </button>
                                )}
                            </section>
                            <section className={cn(CARD, "flex flex-col p-2")}>
                                <h3 className="px-3 pb-2 pt-3 text-left text-sm font-black text-foreground">{t("offers.pt.s.payments")}</h3>
                                {payments.length === 0 && <p className="p-3 text-left text-sm text-muted">{t("offers.pt.s.noPay")}</p>}
                                {payments.map((p) =>
                                    asking?.id === p.id ? (
                                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#E5243B]/10 p-3 text-sm font-semibold text-foreground" role="alert">
                                            {t("offers.pt.p.voidAsk")}
                                            <span className="flex gap-2">
                                                <button type="button" onClick={() => setAsking(null)} className={cn(QUIET_BTN, "h-10")}>
                                                    {t("offers.cd.n.cancel")}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={takeBack.isPending}
                                                    onClick={() =>
                                                        takeBack.mutate(p.id, {
                                                            onSuccess: () => {
                                                                setAsking(null);
                                                                toast({ title: t("offers.pt.p.voided"), variant: "success" });
                                                            },
                                                            onError: () => toast({ title: t("offers.cd.saveFailed"), variant: "error" }),
                                                        })
                                                    }
                                                    className={cn(DANGER_BTN, "h-10")}
                                                    data-testid="offer-payment-void-confirm"
                                                >
                                                    {t("offers.pt.p.void")}
                                                </button>
                                            </span>
                                        </div>
                                    ) : (
                                        <div key={p.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm" data-testid="offer-statement-payment">
                                            <span className="text-left font-bold tabular-nums text-foreground">{p.paid_on}</span>
                                            <span className="min-w-0 flex-1 truncate text-left text-xs text-muted" dir="auto">
                                                {p.note}
                                            </span>
                                            {p.voided_at && <Pill>{t("offers.pt.p.voided")}</Pill>}
                                            <MoneyFigure amount={p.amount_iqd} className={cn("font-black text-foreground", p.voided_at && "text-muted line-through")} />
                                            {canEdit && !p.voided_at && (
                                                <button type="button" onClick={() => setAsking(p)} title={t("offers.pt.p.void")} aria-label={t("offers.pt.p.void")} className={cn(ICON_BTN, "h-8 w-8")} data-testid="offer-payment-void">
                                                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                </button>
                                            )}
                                        </div>
                                    ),
                                )}
                            </section>
                        </>
                    )}
                </div>
            </DialogWindowContent>
        </Dialog>
    );
}
