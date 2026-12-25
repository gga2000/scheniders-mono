"use client";

import type { ReactNode } from "react";
import { Pencil, Plus, ReceiptText, Truck, Wallet } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { codeLines, codeLink, lineName, type Balance, type CodeRow, type Partner } from "@/lib/offers/offer-codes";
import { cn } from "@/lib/utils";
import { CopyButton } from "../codes/copy-button";
import { SOLID_BTN, WINE_SOFT } from "../offers-subpage";
import { CARD, ICON_BTN, Pill, QUIET_BTN } from "../offers-ui";
import { MoneyFigure } from "../results/money-figure";
import { OutcomeBar } from "../results/outcome-bar";
import { PartnerFace } from "./platform-mark";

interface Props {
    partner: Partner;
    balance: Balance;
    codes: readonly CodeRow[];
    storeUrl: string;
    now: number;
    canEdit: boolean;
    /** Making a code also needs the products permission. */
    canMake: boolean;
    onPay: () => void;
    onStatement: () => void;
    onEdit: () => void;
    onNewCode: () => void;
}

/** One partner on one wide line: who, their codes, what they brought, and
 *  delivered, commission, paid and left as figures. */
export function PartnerCard({ partner, balance, codes, storeUrl, now, canEdit, canMake, onPay, onStatement, onEdit, onNewCode }: Props) {
    const { t } = useLanguage();
    const orders = balance.delivered + balance.open + balance.returned + balance.cancelled;
    const running = codes.some((c) => c.is_active);
    return (
        <article className={cn(CARD, "grid grid-cols-1 items-center gap-6 p-5 @[720px]:grid-cols-[minmax(0,1fr)_minmax(180px,1fr)_auto] @[1120px]:grid-cols-[minmax(220px,1.1fr)_minmax(180px,0.9fr)_minmax(420px,2fr)_auto]")} data-testid={`offer-partner-${partner.id}`}>
            <div className="flex min-w-0 items-center gap-4">
                <PartnerFace name={partner.name} platform={partner.platform} lit={running} />
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-left text-lg font-black text-foreground" dir="auto">
                        {partner.name}
                    </h3>
                    <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-muted">
                        <span className="truncate text-left" dir="auto">
                            {partner.commission_kind === "fixed" ? t("offers.pt.perOrder", { v: partner.commission_value.toLocaleString("en-US") }) : t("offers.pt.percent", { v: partner.commission_value })}
                        </span>
                        {!running && <Pill>{t("offers.cd.s.off")}</Pill>}
                    </span>
                </div>
                {canEdit && (
                    <button type="button" onClick={onEdit} title={t("offers.pt.edit")} aria-label={t("offers.pt.edit")} className={cn(ICON_BTN, "h-8 w-8")} data-testid="offer-partner-edit">
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
                <span className="flex flex-wrap items-center gap-2">
                    {codeLines(codes, [], now).map((line) => (
                        <span key={line.key} className="flex min-w-0 max-w-full items-center gap-1">
                            <span className={cn("min-w-0 truncate rounded-xl border border-dashed border-[var(--ink)]/40 px-3 py-1.5 text-sm font-black text-foreground", line.kind === "code" && "font-mono", line.state !== "live" && "opacity-50")} dir="auto">
                                {lineName(line)}
                            </span>
                            {line.kind === "batch" ? (
                                <CopyButton className="h-8 w-8" text={() => line.codes.map((c) => c.code).join("\n")} label={t("offers.cd.copyAll")} />
                            ) : (
                                <CopyButton link className="h-8 w-8" text={() => codeLink(storeUrl, line.first.code)} label={t("offers.cd.copyLink")} />
                            )}
                        </span>
                    ))}
                    {canMake && (
                        <button type="button" onClick={onNewCode} title={t("offers.cd.n.another")} aria-label={t("offers.cd.n.another")} className={cn(ICON_BTN, "h-8 w-8 border-dashed")} data-testid="offer-partner-new-code">
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    )}
                </span>
                {orders > 0 && <OutcomeBar counts={{ ...balance, orders }} />}
            </div>
            <div className="flex flex-col gap-3 @[720px]:order-last @[720px]:col-span-3 @[1120px]:order-none @[1120px]:col-span-1">
                <dl className="grid grid-cols-[0.6fr_1fr_1fr_1.25fr] gap-3">
                    <Figure label={t("offers.pt.delivered")}>{balance.delivered.toLocaleString("en-US")}</Figure>
                    <Figure label={t("offers.pt.earned")}>
                        <MoneyFigure amount={balance.earned} />
                    </Figure>
                    <Figure label={t("offers.pt.paid")}>
                        <MoneyFigure amount={balance.paid} />
                    </Figure>
                    <Figure label={t(balance.owed < 0 ? "offers.pt.ahead" : "offers.pt.owed")} lit={balance.owed > 0}>
                        <MoneyFigure amount={Math.abs(balance.owed)} plain />
                    </Figure>
                </dl>
                {balance.open > 0 && (
                    <p className="flex items-center gap-2 text-xs font-semibold text-[#8A6100] dark:text-[#FBBF24]">
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span dir="auto">{t("offers.pt.open", { count: balance.open })}</span>
                    </p>
                )}
            </div>
            <div className="flex gap-2 whitespace-nowrap @[1120px]:flex-col">
                {canEdit && (
                    <button type="button" onClick={onPay} className={cn(SOLID_BTN, "h-10")} data-testid="offer-partner-pay">
                        <Wallet className="h-4 w-4" aria-hidden="true" />
                        {t("offers.pt.pay")}
                    </button>
                )}
                <button type="button" onClick={onStatement} className={cn(QUIET_BTN, "h-10")} data-testid="offer-partner-statement">
                    <ReceiptText className="h-4 w-4" aria-hidden="true" />
                    {t("offers.pt.statement")}
                </button>
            </div>
        </article>
    );
}

function Figure({ label, lit = false, children }: { label: string; lit?: boolean; children: ReactNode }) {
    return (
        <div className={cn("flex flex-col gap-1", lit && cn("-my-2 rounded-2xl px-3 py-2", WINE_SOFT))}>
            <dt className={cn("text-left text-xs font-semibold", !lit && "text-muted")}>{label}</dt>
            <dd className="text-left text-lg font-black tabular-nums min-[1400px]:text-xl">{children}</dd>
        </div>
    );
}
