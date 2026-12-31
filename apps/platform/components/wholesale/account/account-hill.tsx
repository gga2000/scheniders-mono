"use client";

import { Banknote, CalendarClock, ClipboardCheck } from "lucide-react";
import { HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useLanguage } from "@/hooks/use-language";
import { accountDays, balanceOf, lateOf, lateSteps, openDebts, trialOf } from "@/lib/wholesale/account-view";
import { daysAgo, shortDay } from "@/lib/wholesale/days";
import { SKY_OF, standingOf } from "@/lib/wholesale/standing";
import { agoInside, agoText } from "@/lib/wholesale/words";
import type { Account } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY, FILL_BUTTON, hillCard } from "../look";
import { useWholesaleWindow } from "../window-context";
import { moveName } from "./move-words";

const PILL = "rounded-full px-4 py-1 text-sm font-bold";

/** The whole account in one picture: what is left on the shop today, big, and the days that led to it. */
export function AccountHill({ account }: { account: Account }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { shop, today } = account;
    const balance = balanceOf(account);
    const late = lateOf(account);
    const steps = lateSteps(account.plan);
    const oldest = openDebts(account)[0];
    const tone = SKY_OF[standingOf({ balance, late: late.amount, debt_limit: shop.debt_limit })];
    const days = accountDays(account);
    const over = balance - shop.debt_limit;
    const plain = tone === "sand" ? "bg-[#1d1715]/[0.08]" : "bg-white/[0.17]";
    const loud = "bg-[#ffd29a] text-[#1d1715]";
    const trial = trialOf(account.trial);
    const promised = shop.promise_on && balance > 0 ? { late: daysAgo(today, shop.promise_on), amount: Math.min(shop.promise_amount ?? balance, balance), day: shop.promise_on } : null;

    return (
        <section className={cn("relative flex flex-col overflow-hidden rounded-[24px]", balance > 0 && days.length > 2 ? "min-h-[416px]" : "min-h-[320px]")} style={hillCard(tone)}>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-7 pt-6 max-md:px-5 max-md:pt-5">
                <div>
                    <h2 className="text-base font-bold">{balance < 0 ? t("wholesale.hisWithYou") : balance ? t("wholesale.account.owes") : t("wholesale.account.his")}</h2>
                    <p className={cn("text-[clamp(46px,6vw,82px)] font-bold leading-[1.05]", DISPLAY)}>{balance ? <RollingNumber value={Math.abs(balance)} format={formatCount} /> : t("wholesale.clean")}</p>
                </div>
                <div className={cn("flex flex-col items-end gap-1.5 max-md:w-full max-md:items-start", trial.pieces > 0 && "order-last w-full flex-row flex-wrap items-center")}>
                    {promised ? (
                        <button type="button" disabled={!mayWrite} onClick={() => open({ kind: "promise", shopId: shop.id })} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-[15px] font-bold text-[#1d1715] hover:bg-[#ffe9c9]">
                            <Banknote className="size-[18px]" aria-hidden="true" />
                            {promised.late > 0 ? t("wholesale.account.brokePromise", { amount: formatCount(promised.amount), day: shortDay(promised.day) }) : promised.late === 0 ? t("wholesale.account.promiseToday", { amount: formatCount(promised.amount) }) : t("wholesale.account.promise", { amount: formatCount(promised.amount), day: shortDay(promised.day) })}
                        </button>
                    ) : balance > 0 && mayWrite && (
                        <button type="button" onClick={() => open({ kind: "promise", shopId: shop.id })} className={cn(PILL, plain, "inline-flex min-h-10 items-center gap-2 hover:brightness-110")}><CalendarClock className="size-[17px]" aria-hidden="true" />{t("wholesale.account.askPromise")}</button>
                    )}
                    <span className={cn(PILL, over > 0 ? loud : plain)}>{over > 0 ? t("wholesale.account.over", { over: formatCount(over) }) : t("wholesale.limit", { limit: formatCount(shop.debt_limit) })}</span>
                    {late.amount > 0
                        ? <span className={cn(PILL, loud)}>{late.moves.length ? t("wholesale.account.late", { amount: formatCount(late.amount - steps), from: late.moves.slice(0, 2).map((m) => moveName(t, m)).join(t("wholesale.and")) }) : t("wholesale.plan.lateSteps", { amount: formatCount(steps) })}</span>
                        : oldest && <span className={cn(PILL, plain)}>{t("wholesale.account.oldest", { ago: agoText(t, today, oldest.day) })}</span>}
                </div>
                {trial.pieces > 0 && (
                    <div className="grid justify-items-end text-right max-md:w-full max-md:justify-items-start max-md:text-left">
                        <h3 className="text-base font-bold">{t("wholesale.trial.title")}</h3>
                        <p className={cn("text-[44px] font-bold leading-[1.1]", DISPLAY, tone !== "sand" && "text-[#ffd29a]")}><RollingNumber value={trial.value} format={formatCount} /></p>
                        <p className="text-[15px] font-semibold">{account.trial_since ? t(account.trial_since.counted ? "wholesale.trial.counted" : "wholesale.trial.since", { pieces: t("wholesale.n.pieces", { count: trial.pieces }), ago: agoInside(t, today, account.trial_since.day) }) : t("wholesale.n.pieces", { count: trial.pieces })}</p>
                        {mayWrite && <button type="button" onClick={() => open({ kind: "count", shopId: shop.id })} className={cn(FILL_BUTTON, "mt-2.5", tone === "sand" ? "bg-[#1d1715] text-white hover:bg-[#1d1715]/85 dark:bg-[#1d1715] dark:hover:bg-[#1d1715]/85" : "bg-[#ffd29a] text-[#1d1715] hover:bg-[#ffc078] dark:bg-[#ffd29a] dark:hover:bg-[#ffc078]")}><ClipboardCheck className="size-[18px]" aria-hidden="true" />{t("wholesale.count.do")}</button>}
                    </div>
                )}
            </div>
            <HillChart
                className="min-h-[190px] flex-1" label={shop.name} tone={tone} foot highlight={days.length - 1}
                points={days.map((d, i) => ({ label: d.before ? "" : d.day === today ? t("wholesale.ago.today") : shortDay(d.day), value: Math.max(0, d.balance), text: d.before || i === days.length - 1 ? "" : formatCount(Math.max(0, d.balance)), at: d.at }))}
            />
        </section>
    );
}
