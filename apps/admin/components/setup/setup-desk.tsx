"use client";

import { useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { LiveDot, MAIN_BUTTON, QUIET_BUTTON, ToneChip } from "@/components/shared/kit";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { countAr, formatCount, formatIQD, formatWhen, type ArabicCount } from "@/lib/format";
import { currentSetupStep, SETUP_STEPS, setupStepDone, type SetupFacts, type SetupStepKey } from "@/lib/shop-setup";
import { SetupBand } from "./setup-band";
import { SetupStep } from "./setup-step";
import { StepBody, stepOpens } from "./step-body";

/*
 * Set-up calls (admin app round 1, Ali 24 Dec 2026): one shop's five steps on
 * one line, only the step the call is on open. Staff read the line, the owner
 * does it on their phone, and the step ticks itself. The desk takes its data
 * as props, so the preview page can draw it with sample data.
 */

export type SetupStepAction = "start" | "link_sent" | "finish";

export interface SetupDeskProps {
  facts: SetupFacts;
  /** The filled WhatsApp message with the store link. */
  linkMessage: string;
  onStep: (step: SetupStepAction) => void;
  onSavePrices: (prices: { baghdad: number; others: number }) => void;
  /** What is being saved, so only its button spins. */
  saving: SetupStepAction | "prices" | null;
}

const STEPS_AR: ArabicCount = { one: "خطوة وحدة", two: "خطوتين", few: "خطوات" };
const PRODUCTS_AR: ArabicCount = { one: "منتج واحد", two: "منتجين", few: "منتجات" };

export function SetupDesk({ facts, linkMessage, onStep, onSavePrices, saving }: SetupDeskProps) {
  const t = useT();
  // A step opened by hand stays open until it is done; then the desk goes back to the step the call is on.
  const [picked, setPicked] = useState<{ step: SetupStepKey; wasDone: boolean } | null>(null);
  const current = currentSetupStep(facts);
  const held = picked && (picked.wasDone || !setupStepDone(facts, picked.step)) ? picked.step : null;
  const open = held ?? current;
  const busy = saving !== null;
  const now = new Date(useLiveTick(60_000));
  const title = t("Set-up steps", "خطوات التجهيز");

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <SetupBand facts={facts} name={facts.name ?? `#${facts.display_id ?? ""}`} onStart={() => onStep("start")} starting={saving === "start"} busy={busy} />
      <section aria-label={title} className="pastel-card overflow-hidden p-0">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[var(--card-border)] px-6 py-3.5 max-sm:px-5">
          <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
          <p className="flex items-center gap-2 text-[13px] text-foreground/65">
            {facts.call && <LiveDot />}
            {t("Each step ticks itself when it is done in the shop", "الخطوة تتأشر وحدها من تخلص بالمتجر")}
          </p>
        </header>
        <ol className="grid grid-cols-1 px-6 py-5 max-sm:px-5" aria-label={title}>
          {SETUP_STEPS.map((step, i) => {
            const done = setupStepDone(facts, step);
            return (
              <SetupStep
                key={step}
                step={step}
                done={done}
                current={step === current}
                open={step === open}
                last={i === SETUP_STEPS.length - 1}
                result={<StepResult step={step} facts={facts} now={now} />}
                onOpen={() => setPicked(step === open ? null : { step, wasDone: done })}
              >
                {stepOpens(facts, step) && (
                  <StepBody step={step} facts={facts} linkMessage={linkMessage} onLinkSent={() => onStep("link_sent")} onSavePrices={onSavePrices} savingPrices={saving === "prices"} busy={busy} />
                )}
              </SetupStep>
            );
          })}
        </ol>
        {(facts.call || current === null) && <DeskFoot facts={facts} onFinish={() => onStep("finish")} finishing={saving === "finish"} busy={busy} />}
      </section>
    </div>
  );
}

/** What came of a step, at the right of its line. */
function StepResult({ step, facts, now }: { step: SetupStepKey; facts: SetupFacts; now: Date }): ReactNode {
  const t = useT();
  const lang = useConsoleLang();
  const at = step === "test_order" ? facts.store_order_at : step === "store_link" ? facts.link_sent_at : null;
  if (at) return formatWhen(at, now, lang);
  if (step === "products" && facts.products > 0) {
    return t(`${facts.products} ${facts.products === 1 ? "product" : "products"}`, countAr(facts.products, PRODUCTS_AR));
  }
  if (step === "delivery" && facts.delivery_from_iqd !== null && facts.delivery_to_iqd !== null) return <DeliveryPrices from={facts.delivery_from_iqd} to={facts.delivery_to_iqd} />;
  if (step === "delivery" && facts.delivery_in_draft) return <ToneChip tone="amber">{t("Not published yet", "بعدها ما منشورة")}</ToneChip>;
  return null;
}

/** What customers pay for delivery, to read back to the owner. */
function DeliveryPrices({ from, to }: { from: number; to: number }) {
  const t = useT();
  if (to === 0) return t("Free", "مجاني");
  if (from === to) return formatIQD(to);
  return t(`${formatCount(from)} to ${formatIQD(to)}`, `من ${formatCount(from)} إلى ${formatIQD(to)}`);
}

/** The end of the call: what is still open, and the button that closes it. */
function DeskFoot({ facts, onFinish, finishing, busy }: { facts: SetupFacts; onFinish: () => void; finishing: boolean; busy: boolean }) {
  const t = useT();
  const left = SETUP_STEPS.filter((step) => !setupStepDone(facts, step));
  const ready = left.length === 0;
  const words = ready
    ? t("The shop is ready to sell.", "المتجر جاهز للبيع.")
    : left.length === 1 && left[0] === "store_link"
      ? t("Only the store link is left.", "بقى بس رابط المتجر.")
      : t(
          `${left.length} ${left.length === 1 ? "step" : "steps"} left. The shop stays on the list, so you can go on later.`,
          `باقي ${countAr(left.length, STEPS_AR)}. المتجر يبقى بالقائمة، وتكدر تكمله بعدين.`,
        );
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--card-border)] bg-foreground/[0.02] px-6 py-4 max-sm:px-5">
      <p className={ready ? "text-[14px] font-semibold text-foreground" : "text-[14px] text-foreground/75"}>{words}</p>
      {facts.call && (
        <button type="button" className={ready ? MAIN_BUTTON : QUIET_BUTTON} disabled={busy} aria-busy={finishing} onClick={onFinish}>
          {finishing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
          {t("Finish the call", "خلّص الاتصال")}
        </button>
      )}
    </footer>
  );
}
