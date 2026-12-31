"use client";

import { Check, Handshake, MessageCircle } from "lucide-react";
import { cn } from "@scheniders/shared";
import { planSteps, shortDay } from "@scheniders/shared/wholesale";
import { StairsChart } from "@scheniders/ui/stairs-chart";
import type { ShopPlan } from "@/lib/shop-link/page-data";
import { grouped } from "@/lib/shop-link/words";
import { DISPLAY, GREEN_BUTTON, WHITE_BUTTON } from "../look";
import { useShop } from "../shop-context";

/** Its debt in weekly steps: it says yes here, and then sees every step it paid. */
export function PlanCard({ plan }: { plan: ShopPlan }) {
  const { page, words, tell, chat, busy } = useShop();
  // Nothing is late on a plan nobody said yes to.
  const steps = planSteps(plan, plan.agreed_on ? page.today : plan.first_on);
  const talk = chat(words.sayPlan(page.shop.name));
  const lateSince = steps.find((step) => step.late)?.day;
  const [title, big] = plan.still === 0 ? [words.plan, words.planDone] : plan.agreed_on ? [words.planEvery(plan.first_on), grouped(plan.step)] : [`${words.plan} ${words.planWeeks(steps.length)}`, grouped(plan.step)];
  return (
    <section className="overflow-hidden rounded-[22px] bg-[#d91f36] text-white">
      <div className="px-5 pt-4">
        <h2 className="text-left text-[15px] font-bold [unicode-bidi:plaintext] first-letter:uppercase">{title}</h2>
        <p className={cn("text-left text-[46px] font-bold leading-[1.1] [unicode-bidi:plaintext]", DISPLAY)}>{big}</p>
        <p className="mt-0.5 flex flex-wrap justify-between gap-x-4 text-[15px] font-bold">
          <span className="inline-block [unicode-bidi:plaintext] first-letter:uppercase">
            {lateSince ? words.planLate(plan.late, lateSince) : plan.agreed_on && plan.next_on && plan.next_amount ? words.planNext(plan.next_amount, plan.next_on) : plan.still > 0 ? words.planEvery(plan.first_on) : ""}
          </span>
          {plan.still > 0 && <span className="[unicode-bidi:plaintext]">{words.planEnds(steps[steps.length - 1].day)}</span>}
        </p>
      </div>
      <StairsChart steps={steps} label={words.plan} dayName={shortDay} className="mt-3 min-h-[170px]" />
      {plan.still > 0 && (plan.agreed_on ? (
        <p className="flex min-h-14 items-center gap-3 bg-[#1d6b40] px-5 py-3 text-[16px] font-bold"><Handshake className="size-6 shrink-0" aria-hidden="true" /><span className="flex-1 text-left [unicode-bidi:plaintext]">{words.planAgreed}</span></p>
      ) : (
        <div className={cn("grid gap-2.5 bg-[#1d1715] px-3 pb-3", talk && "grid-cols-2")}>
          <button type="button" disabled={busy} onClick={() => void tell({ say: "plan", id: plan.id })} className={cn(GREEN_BUTTON, "min-h-14 px-3")}><Check className="size-5" strokeWidth={2.75} aria-hidden="true" />{words.planYes}</button>
          {talk && <a href={talk} target="_blank" rel="noreferrer" className={cn(WHITE_BUTTON, "min-h-14 px-3")}><MessageCircle className="size-[18px]" aria-hidden="true" />{words.planTalk}</a>}
        </div>
      ))}
    </section>
  );
}
