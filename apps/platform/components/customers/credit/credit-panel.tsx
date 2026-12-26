"use client";

import { useState } from "react";
import { CircleHelp, PackageX, Shuffle, Truck, type LucideIcon } from "lucide-react";
import { useGiveCredit } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { CREDIT_STEP, creditAmounts, creditErrorKey, usualAmount, type CreditCard, type CreditReason, type GivenCredit } from "@/lib/customer-credit";
import { cn, formatIQD } from "@/lib/utils";
import { CreditGiven } from "./credit-given";
import { CreditHistory } from "./credit-history";

/** Who the credit is for, and the order that went wrong when it is given from one. */
export interface CreditFor {
    phone: string;
    name: string;
    order?: { id: string; number: string };
}

const REASONS: { reason: CreditReason; icon: LucideIcon }[] = [
    { reason: "late", icon: Truck },
    { reason: "broken", icon: PackageX },
    { reason: "wrong", icon: Shuffle },
    { reason: "other", icon: CircleHelp },
];
/** The most the database takes in one credit. */
const MOST = 1_000_000;

/**
 * Two presses: the button that opens this, then what happened. The amount is
 * already picked. «شي ثاني» asks for a word first.
 */
export function CreditPanel({ card, to }: { card: CreditCard; to: CreditFor }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const give = useGiveCredit();
    const amounts = creditAmounts(card.room_iqd);
    const [picked, setPicked] = useState<number | null>(null);
    /** Typed by hand, as typed; null while a tile is picked. */
    const [typed, setTyped] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [id, setId] = useState(() => crypto.randomUUID());
    const [given, setGiven] = useState<GivenCredit | null>(null);

    if (given) return <CreditGiven given={given} to={to} onUndone={() => setGiven(null)} />;

    const amount = typed === null ? picked ?? usualAmount(amounts) : Number(typed);
    const most = Math.min(card.room_iqd ?? MOST, MOST);
    const amountOk = amount >= CREDIT_STEP && amount <= most && amount % CREDIT_STEP === 0;

    const submit = (reason: CreditReason, words?: string) =>
        give.mutate(
            { id, phone: to.phone, customerName: to.name, amount, reason, note: words, orderId: to.order?.id },
            {
                onSuccess: (credit) => {
                    setGiven(credit);
                    setId(crypto.randomUUID());
                    setNote(null);
                },
                onError: (error) => toast.error(t(creditErrorKey(error))),
            },
        );

    return (
        <div data-credit-panel="">
            <header className="px-4 pb-3 pt-3.5 max-md:pt-0">
                {/* The phone's sheet carries this title itself. */}
                <h3 dir={dir} className="text-left text-[15px] font-extrabold text-foreground max-md:hidden">{t("credit.title")}</h3>
                <p dir={dir} className="mt-0.5 text-left text-xs leading-relaxed text-muted max-md:text-start max-md:text-[15px]">{t("credit.sub")}</p>
                {card.left_iqd > 0 && (
                    <p dir={dir} className="mt-2 w-fit rounded-lg bg-[#ffd29a]/45 px-2.5 py-1 text-left text-[12.5px] font-bold tabular-nums text-[#6a2a35] max-md:text-start max-md:text-[15px] dark:bg-[#ffd29a]/15 dark:text-[#ffd29a]">
                        {t("credit.waitingNow", { amount: formatIQD(card.left_iqd) })}
                    </p>
                )}
            </header>

            {card.can_give && amounts.length === 0 && (
                <p dir={dir} className="px-4 pb-4 text-left text-[13px] font-medium leading-relaxed text-foreground max-md:text-start max-md:text-[16px]">{t("credit.full")}</p>
            )}
            {card.can_give && amounts.length > 0 && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                    <div role="group" aria-label={t("credit.amount")} className="grid auto-cols-fr grid-flow-col gap-2">
                        {amounts.map((choice) => (
                            <button
                                key={choice}
                                type="button"
                                aria-pressed={typed === null && amount === choice}
                                onClick={() => { setPicked(choice); setTyped(null); }}
                                className={cn(
                                    "h-14 rounded-xl border text-[20px] font-extrabold tabular-nums transition-colors max-md:h-16 max-md:rounded-[18px] max-md:text-[22px]",
                                    typed === null && amount === choice
                                        ? "border-[#6a2a35] bg-[#6a2a35] text-[#ffd29a]"
                                        : "border-[var(--card-border)] text-foreground hover:border-[#6a2a35]/50",
                                )}
                            >
                                {choice.toLocaleString("en-US")}
                            </button>
                        ))}
                    </div>
                    {typed === null ? (
                        <button type="button" onClick={() => setTyped("")} className="w-fit text-[12.5px] font-semibold text-muted underline decoration-foreground/25 underline-offset-4 hover:text-foreground max-md:min-h-11 max-md:text-[15px]">
                            {t("credit.otherAmount")}
                        </button>
                    ) : (
                        <label className="flex flex-col gap-1">
                            <input
                                autoFocus
                                inputMode="numeric"
                                dir="ltr"
                                value={typed}
                                onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 7))}
                                aria-label={t("credit.otherAmount")}
                                className="h-11 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-base font-bold tabular-nums max-md:h-[52px] max-md:rounded-[18px] max-md:px-4 max-md:text-[18px] text-foreground focus:outline-none focus:ring-2 focus:ring-[#6a2a35]/30"
                            />
                            <bdi dir={dir} className="text-left text-[11.5px] text-muted max-md:text-start max-md:text-[14px]">{t("credit.otherAmount.hint", { min: CREDIT_STEP.toLocaleString("en-US"), max: most.toLocaleString("en-US") })}</bdi>
                        </label>
                    )}

                    <p dir={dir} className="text-left text-xs font-semibold text-muted max-md:text-start max-md:text-[15px]">{t("credit.why")}</p>
                    <div className="grid grid-cols-2 gap-2">
                        {REASONS.map(({ reason, icon: Icon }) => (
                            <button
                                key={reason}
                                type="button"
                                disabled={!amountOk || give.isPending}
                                aria-pressed={reason === "other" ? note !== null : undefined}
                                onClick={() => (reason === "other" ? setNote(note === null ? "" : null) : submit(reason))}
                                className={cn(
                                    "flex h-11 items-center gap-2 rounded-xl border border-[var(--card-border)] px-3 text-left text-[13px] font-semibold text-foreground transition-colors hover:border-[#6a2a35]/50 hover:bg-[#ffd29a]/20 disabled:opacity-50 max-md:h-14 max-md:rounded-[18px] max-md:text-start max-md:text-[16px]",
                                    reason === "other" && note !== null && "border-[#6a2a35]/60 bg-[#ffd29a]/20",
                                )}
                            >
                                <Icon className="size-4 shrink-0 text-[#6a2a35] max-md:size-5 dark:text-[#ffd29a]" aria-hidden="true" />
                                {t(`credit.reason.${reason}`)}
                            </button>
                        ))}
                    </div>
                    {note !== null && (
                        <form
                            className="flex gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (note.trim() && amountOk && !give.isPending) submit("other", note.trim());
                            }}
                        >
                            <input
                                autoFocus
                                dir="auto"
                                value={note}
                                maxLength={300}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder={t("credit.other.placeholder")}
                                className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-left text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-[#6a2a35]/30 max-md:h-[52px] max-md:rounded-[18px] max-md:px-4 max-md:text-start max-md:text-[16px]"
                            />
                            <button type="submit" disabled={!note.trim() || !amountOk || give.isPending} className="h-11 shrink-0 rounded-xl bg-[#6a2a35] px-4 text-[13px] font-bold text-[#ffd29a] disabled:opacity-50 max-md:h-[52px] max-md:rounded-[18px] max-md:text-[16px]">
                                {t("credit.other.give")}
                            </button>
                        </form>
                    )}
                </div>
            )}
            <CreditHistory credits={card.credits} />
        </div>
    );
}
