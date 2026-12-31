"use client";

import { useState } from "react";
import { Handshake, MessageCircle, TrendingDown } from "lucide-react";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { StairsChart } from "@scheniders/ui/stairs-chart";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { useLanguage } from "@/hooks/use-language";
import { useShopLink } from "@/hooks/use-shop-link";
import { useWholesaleAccount } from "@/hooks/use-wholesale";
import { useWholesaleMoves } from "@/hooks/use-wholesale-moves";
import { balanceOf } from "@/lib/wholesale/account-view";
import { shortDay } from "@/lib/wholesale/days";
import { planText, whoOf } from "@/lib/wholesale/messages";
import { newPlan, nextWeekday, weeksToChoose } from "@/lib/wholesale/plan-view";
import { planSteps } from "@scheniders/shared/wholesale";
import type { Account } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { CARD, CHOICE, DISPLAY, FILL_BUTTON, SAVE_BUTTON } from "../look";
import { LoadState } from "../load-state";
import { Slider } from "../slider";
import { useTellShop } from "../use-tell-shop";
import { FootTotal, Frame } from "./frame";
import { WindowShop, WindowWaiting } from "./pick-shop";

/** Splits all that a shop owes over some weeks: the same amount every week, on one day of the week. */
export function PlanWindow({ shopId, onClose }: { shopId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const read = useWholesaleAccount(shopId);
    if (read.data) return <DrawUp account={read.data} onClose={onClose} />;
    return <Frame title={t("wholesale.plan.title")} icon={TrendingDown} onClose={onClose}><LoadState read={read} waiting={<WindowWaiting />}>{() => null}</LoadState></Frame>;
}

const USUAL_WEEKS = 8;
/** The day shops settle their accounts. */
const THURSDAY = 4;
/** The week as it runs in Iraq, from Saturday. */
const WEEK = [6, 0, 1, 2, 3, 4, 5] as const;

function DrawUp({ account, onClose }: { account: Account; onClose: () => void }) {
    const { t, language } = useLanguage();
    const { press, said, busy } = useWholesaleMoves();
    const tell = useTellShop();
    const linkOf = useShopLink();
    const { shop, today, plan: before } = account;
    const [id] = useState(() => crypto.randomUUID());
    // The debt as this window opened on it: if it moves meanwhile, the save is refused and says so.
    const total = Math.max(0, balanceOf(account));
    const { fewest, most } = weeksToChoose(total);
    const [asked, setWeeks] = useState(USUAL_WEEKS);
    const [weekday, setWeekday] = useState<number>(THURSDAY);
    if (!total) return <Frame title={t("wholesale.plan.title")} icon={TrendingDown} size="s" onClose={onClose} head={<WindowShop name={shop.name} />}><p className="py-8 text-center font-medium text-muted-foreground">{t("wholesale.plan.owesNothing")}</p></Frame>;

    const plan = newPlan(total, Math.min(asked, most), nextWeekday(today, weekday));
    const steps = planSteps(plan, today);
    const ends = steps[steps.length - 1].day;
    const every = WHOLESALE_WORDS[language].every(plan.first_on);

    const undo = async () => {
        if (!(await press((calls) => calls.markPlan(id, "close")))) return;
        if (before && before.still > 0) await press((calls) => calls.markPlan(before.id, "open"));
    };
    const save = async (agreed: boolean) => {
        if (!(await press((calls) => calls.savePlan({ id, shopId: shop.id, total, step: plan.step, firstOn: plan.first_on, agreed })))) return;
        onClose();
        said(t(agreed ? "wholesale.plan.didAgree" : "wholesale.plan.didSave", { name: shop.name }), () => void undo());
        if (!agreed) tell(shop, planText(whoOf(shop), plan, ends, shop.link === "open" ? linkOf(shop.link_code) : null));
    };
    return (
        <Frame
            title={t("wholesale.plan.title")} icon={TrendingDown} onClose={onClose} head={<WindowShop name={shop.name} />}
            footer={(
                <>
                    <FootTotal words={<span className="whitespace-normal">{t("wholesale.plan.same")}</span>} />
                    <button type="button" disabled={busy} onClick={() => void save(true)} className={cn(FILL_BUTTON, "min-h-14 px-5 max-md:flex-1")}><Handshake className="size-5" aria-hidden="true" />{t("wholesale.plan.agreedHere")}</button>
                    <button type="button" disabled={busy} onClick={() => void save(false)} className={cn(SAVE_BUTTON, "px-5 max-md:flex-1")}><MessageCircle className="size-5" aria-hidden="true" />{t("wholesale.plan.send")}</button>
                </>
            )}
        >
            <section className="overflow-hidden rounded-[22px] bg-[#d91f36] text-white">
                <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 px-6 pt-5 max-md:px-5">
                    <div>
                        <p className="text-base font-bold [unicode-bidi:plaintext] first-letter:uppercase">{every}</p>
                        <p className={cn("text-[clamp(52px,8vw,78px)] font-bold leading-[1.05]", DISPLAY)}><RollingNumber value={plan.step} format={formatCount} /></p>
                    </div>
                    <div className="text-right font-bold max-md:text-left">
                        <p className="text-base">{t("wholesale.plan.of", { amount: formatCount(total) })}</p>
                        <p className={cn("text-[26px] leading-tight text-[#ffd29a]", DISPLAY)}>{t("wholesale.plan.ends", { day: shortDay(ends) })}</p>
                    </div>
                </div>
                <StairsChart steps={steps} label={t("wholesale.plan.title")} dayName={shortDay} className="mt-2 min-h-[230px]" />
            </section>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className={cn(CARD, "grid content-start gap-4 rounded-[18px] px-5 py-4")}>
                    <span className="flex items-baseline justify-between gap-3">
                        <span className="text-base font-bold text-foreground">{t("wholesale.plan.howLong")}</span>
                        <span className={cn("text-[22px] font-bold text-foreground", DISPLAY)}>{t("wholesale.n.weeks", { count: steps.length })}</span>
                    </span>
                    {most > fewest && <Slider min={fewest} max={most} value={Math.min(asked, most)} onChange={(e) => setWeeks(Number(e.target.value))} aria-label={t("wholesale.plan.howLong")} className="mb-2" />}
                </label>
                <fieldset className={cn(CARD, "rounded-[18px] px-5 pb-4 pt-3.5")}>
                    <legend className="float-left mb-2.5 w-full text-base font-bold text-foreground">{t("wholesale.plan.which")}</legend>
                    <div className="clear-both flex flex-wrap gap-1.5">
                        {WEEK.map((day) => <button key={day} type="button" aria-pressed={day === weekday} onClick={() => setWeekday(day)} className={cn(CHOICE, "px-3")}>{WHOLESALE_WORDS[language].weekday(day)}</button>)}
                    </div>
                </fieldset>
            </div>
        </Frame>
    );
}
