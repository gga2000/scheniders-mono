"use client";

import { Check, Loader2, Phone, PhoneCall } from "lucide-react";
import { CopyableText } from "@/components/shared/copyable-text";
import { BUTTON_SHAPE, CountUp, INK_BAND } from "@/components/shared/kit";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { ownerDialLink } from "@/lib/owner-whatsapp";
import { callClock, SETUP_STEPS, setupStepDone, type SetupFacts } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";

const CALL = cn(BUTTON_SHAPE, "whitespace-nowrap px-3.5 [grid-area:call] @min-[620px]:px-4");
const WHITE = "bg-white text-[#1E1E1E] hover:bg-white/90";
const OUTLINED = "border border-white/25 text-white hover:bg-white/10";

/*
 * One order for the reader and two shapes: three short lines where the band is
 * narrow (a phone, so the step the call is on starts high), and side by side
 * where there is room, each part in its own place.
 */
const PARTS = cn(
  "flex flex-col gap-y-3",
  "@min-[620px]:grid @min-[620px]:grid-cols-[minmax(0,1fr)_auto_auto_auto] @min-[620px]:items-center @min-[620px]:gap-x-6 @min-[620px]:gap-y-1.5",
  "@min-[620px]:[grid-template-areas:'name_who_phone_call'_'steps_clock_phone_call']",
);
const LINE = "flex items-center justify-between gap-4 @min-[620px]:contents";

export interface SetupBandProps {
  facts: SetupFacts;
  name: string;
  /** The call's two ends, one button in one place. */
  onStep: (step: "start" | "finish") => void;
  /** Which of the two is being saved. */
  saving: "start" | "finish" | null;
  /** Something on the desk is being saved: the call can neither start nor end meanwhile. */
  busy: boolean;
}

/** Who is on the phone: the shop, how far it is, the call's clock, the owner's number, and the one button that starts the call and ends it. */
export function SetupBand({ facts, name, onStep, saving, busy }: SetupBandProps) {
  const t = useT();
  const done = SETUP_STEPS.filter((step) => setupStepDone(facts, step)).length;
  const dial = ownerDialLink(facts.owner_phone);
  return (
    <section aria-label={name} className={cn(INK_BAND, "@container rounded-[24px] px-6 py-5 max-sm:px-5")}>
      <div className={PARTS}>
        <div className={LINE}>
          <p className="flex min-w-0 items-baseline gap-2 [grid-area:name]">
            <span className="truncate text-[20px] font-semibold" title={name}>{name}</span>
            {facts.display_id !== null && <span className="shrink-0 text-[13px] tabular-nums text-white/65">#{facts.display_id}</span>}
          </p>
          {facts.call && <Clock startedAt={facts.call.started_at} />}
        </div>
        <div className={LINE}>
          <div className="flex min-w-0 flex-1 items-center gap-3 [grid-area:steps]">
            <div className="flex w-full max-w-[220px] gap-1" role="img" aria-label={t(`${done} of ${SETUP_STEPS.length} done`, `${done} من ${SETUP_STEPS.length}`)}>
              {SETUP_STEPS.map((step) => (
                <span key={step} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", setupStepDone(facts, step) ? "bg-[#7fe0a6]" : "bg-white/35")} />
              ))}
            </div>
            <span className="shrink-0 text-[13px] tabular-nums text-white/65" aria-hidden="true">
              <CountUp value={done} format={(n) => String(n)} />/{SETUP_STEPS.length}
            </span>
          </div>
          {facts.call && (
            <p className="shrink-0 text-[13px] text-white/65 [grid-area:who]">{t(`${facts.call.admin_name} is on the call`, `على الخط: ${facts.call.admin_name}`)}</p>
          )}
        </div>
        {!facts.call && facts.last_finished_at && <LastCall at={facts.last_finished_at} />}
        <div className={cn(LINE, "flex-wrap gap-x-3 gap-y-2")}>
          <div className="shrink-0 [grid-area:phone]">
            {facts.owner_phone ? (
              <CopyableText
                value={facts.owner_phone}
                className="text-[15px] font-semibold leading-5 tabular-nums text-white/85 hover:text-white [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-white/60"
                iconClassName="opacity-100"
              />
            ) : (
              <span className="text-[13px] text-white/65">{t("No phone on this shop", "ماكو رقم لهذا المتجر")}</span>
            )}
            {facts.call && dial && <CallAgain dial={dial} />}
          </div>
          {facts.call ? (
            <FinishButton ready={done === SETUP_STEPS.length} onFinish={() => onStep("finish")} finishing={saving === "finish"} busy={busy} />
          ) : (
            <StartButton dial={dial} onStart={() => onStep("start")} starting={saving === "start"} busy={busy} />
          )}
        </div>
      </div>
    </section>
  );
}

/** The line can drop: the same number again, quiet beside the button that ends the call. */
function CallAgain({ dial }: { dial: string }) {
  const t = useT();
  return (
    <a
      href={dial}
      className="relative flex w-fit items-center gap-1.5 text-xs text-white/65 underline-offset-2 before:absolute before:-inset-x-2 before:-bottom-3 before:-top-0.5 hover:text-white hover:underline"
    >
      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
      {t("Call again", "اتصل مرة ثانية")}
    </a>
  );
}

/** Rings the owner and starts the call's clock; a shop without a number can still be logged. */
function StartButton({ dial, onStart, starting, busy }: { dial: string | null; onStart: () => void; starting: boolean; busy: boolean }) {
  const t = useT();
  const words = (
    <>
      {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <PhoneCall className="h-4 w-4" aria-hidden="true" />}
      {t("Start the call", "ابدي الاتصال")}
    </>
  );
  if (!dial) {
    return (
      <button type="button" className={cn(CALL, WHITE)} disabled={busy} onClick={onStart}>
        {words}
      </button>
    );
  }
  return (
    <a
      href={dial}
      title={t("Rings the owner and starts the clock", "يتصل بصاحب المتجر ويبدي الوقت")}
      className={cn(CALL, WHITE)}
      aria-disabled={busy}
      onClick={(e) => (busy ? e.preventDefault() : onStart())}
    >
      {words}
    </a>
  );
}

/** Ends the call: outlined while steps are open, white once the shop has all five. */
function FinishButton({ ready, onFinish, finishing, busy }: { ready: boolean; onFinish: () => void; finishing: boolean; busy: boolean }) {
  const t = useT();
  return (
    <button type="button" className={cn(CALL, ready ? WHITE : OUTLINED)} disabled={busy} aria-busy={finishing} onClick={onFinish}>
      {finishing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
      {t("Finish the call", "خلّص الاتصال")}
    </button>
  );
}

function Clock({ startedAt }: { startedAt: string }) {
  const tick = useLiveTick(1000);
  return <p className="shrink-0 text-[22px] font-semibold leading-7 tabular-nums [grid-area:clock] @min-[620px]:text-[26px]">{callClock(startedAt, new Date(tick))}</p>;
}

function LastCall({ at }: { at: string }) {
  const t = useT();
  const lang = useConsoleLang();
  const tick = useLiveTick(60_000);
  const when = formatWhen(at, new Date(tick), lang);
  return <p className="text-[13px] text-white/65 @min-[620px]:[grid-column:2] @min-[620px]:[grid-row:1/3]">{t(`Last set-up call ${when}`, `آخر اتصال تجهيز ${when}`)}</p>;
}
