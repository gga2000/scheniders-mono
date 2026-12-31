"use client";

import { Banknote, Handshake, MessageCircle, Pencil } from "lucide-react";
import { StairsChart } from "@scheniders/ui/stairs-chart";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { useLanguage } from "@/hooks/use-language";
import { useShopLink } from "@/hooks/use-shop-link";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import type { PlanStepTaken } from "@/lib/wholesale/calls";
import { shortDay } from "@/lib/wholesale/days";
import { planText, whoOf } from "@/lib/wholesale/messages";
import { stepsOf } from "@/lib/wholesale/plan-view";
import type { Account, ShopPlan } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY } from "../look";
import { useTellShop } from "../use-tell-shop";
import { useWholesaleWindow } from "../window-context";

const BUTTON = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-4 text-sm font-bold disabled:opacity-45";
const LOUD = `${BUTTON} bg-white text-[#1d1715] hover:bg-[#fbeedd]`;
const QUIET = `${BUTTON} bg-[#1d1715]/35 text-white hover:bg-[#1d1715]/55`;

/** The shop's debt in weekly steps: what comes next, the stairs down to nothing, and what can be done about it. */
export function PlanCard({ account, plan }: { account: Account; plan: ShopPlan }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const { press, said, busy } = useWholesaleMoves();
    const tell = useTellShop();
    const linkOf = useShopLink();
    const { shop, today } = account;
    const steps = stepsOf(plan, today);
    const ends = steps[steps.length - 1].day;
    const lateSince = steps.find((step) => step.late)?.day;
    const done = plan.still === 0;

    const mark = async (what: PlanStepTaken, back: PlanStepTaken, words: string) => {
        if (await press((calls) => calls.markPlan(plan.id, what))) said(t(words, { name: shop.name }), () => void press((calls) => calls.markPlan(plan.id, back)));
    };
    const state = done ? t("wholesale.plan.done")
        : !plan.agreed_on ? t("wholesale.plan.waits")
        : lateSince ? t("wholesale.plan.late", { amount: formatCount(plan.late), day: shortDay(lateSince) })
        : plan.next_on && plan.next_amount ? t(plan.next_on === today ? "wholesale.plan.today" : "wholesale.plan.next", { amount: formatCount(plan.next_amount), day: shortDay(plan.next_on) }) : "";
    const agreed = plan.agreed_on && t(plan.agreed_by === "shop" ? "wholesale.plan.byShop" : "wholesale.plan.byMe", { day: shortDay(plan.agreed_on) });
    return (
        <section className={cn("grid overflow-hidden rounded-[24px] text-white md:grid-cols-[minmax(290px,2fr)_minmax(0,3fr)]", done ? "bg-[#1d6b40]" : lateSince ? "bg-[#d91f36]" : "bg-[#6a2a35]")}>
            <div className="flex flex-col items-start gap-1 px-6 pb-5 pt-5 max-md:px-5">
                <h2 className="text-base font-bold [unicode-bidi:plaintext]">{t("wholesale.plan.title")}</h2>
                <p className={cn("text-[clamp(40px,4.4vw,58px)] font-bold leading-[1.1]", DISPLAY)}>{formatCount(done ? plan.total : plan.step)}</p>
                <p className="text-base font-bold [unicode-bidi:plaintext] first-letter:uppercase">{[WHOLESALE_WORDS[language].every(plan.first_on), t("wholesale.plan.ends", { day: shortDay(ends) })].join(t("wholesale.comma"))}</p>
                <p className={cn("mt-2 rounded-full px-3.5 py-1 text-[15px] font-bold [unicode-bidi:plaintext]", lateSince ? "bg-[#ffd29a] text-[#1d1715]" : "bg-[#1d1715]/35")}>{state}</p>
                {agreed && !done && <p className="mt-1 text-sm font-semibold [unicode-bidi:plaintext]">{agreed}</p>}
                {mayWrite && !done && (
                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                        {plan.agreed_on
                            ? <button type="button" onClick={() => open({ kind: "pay", shopId: shop.id })} className={LOUD}><Banknote className="size-[18px]" aria-hidden="true" />{t("wholesale.pay.take")}</button>
                            : (
                                <>
                                    <button type="button" onClick={() => tell(shop, planText(whoOf(shop), plan, ends, shop.link === "open" ? linkOf(shop.link_code) : null))} className={LOUD}><MessageCircle className="size-4" aria-hidden="true" />{t("wholesale.paper.send")}</button>
                                    <button type="button" disabled={busy} onClick={() => void mark("agree", "wait", "wholesale.plan.didAgree")} className={QUIET}><Handshake className="size-[18px]" aria-hidden="true" />{t("wholesale.plan.agreedHere")}</button>
                                </>
                            )}
                        <button type="button" onClick={() => open({ kind: "plan", shopId: shop.id })} className={QUIET}><Pencil className="size-4" aria-hidden="true" />{t("wholesale.plan.change")}</button>
                        <button type="button" disabled={busy} onClick={() => void mark("close", "open", "wholesale.plan.didDrop")} className={QUIET}>{t("wholesale.plan.drop")}</button>
                    </div>
                )}
            </div>
            <StairsChart steps={steps} label={t("wholesale.plan.title")} dayName={shortDay} beside className="min-h-[230px]" />
        </section>
    );
}
