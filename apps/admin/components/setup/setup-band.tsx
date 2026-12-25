"use client";

import { Loader2, Phone, PhoneCall } from "lucide-react";
import { CopyableText } from "@/components/shared/copyable-text";
import { BUTTON_SHAPE, CountUp, INK_BAND } from "@/components/shared/kit";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { ownerDialLink } from "@/lib/owner-whatsapp";
import { callClock, SETUP_STEPS, setupStepDone, type SetupFacts } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";

const RING = cn(BUTTON_SHAPE, "whitespace-nowrap px-3.5 [grid-area:ring] @min-[620px]:px-4");
const START = cn(RING, "bg-white text-[#1E1E1E] hover:bg-white/90");

/*
 * One order for the reader and two shapes: three short lines where the band is
 * narrow (a phone, so the step the call is on starts high), and side by side
 * where there is room, each part in its own place.
 */
const PARTS = cn(
  "flex flex-col gap-y-3",
  "@min-[620px]:grid @min-[620px]:grid-cols-[minmax(0,1fr)_auto_auto_auto] @min-[620px]:items-center @min-[620px]:gap-x-6 @min-[620px]:gap-y-1.5",
  "@min-[620px]:[grid-template-areas:'name_who_phone_ring'_'steps_clock_phone_ring']",
);
const LINE = "flex items-center justify-between gap-4 @min-[620px]:contents";

/** Who is on the phone: the shop, how far it is, the call's clock, and the one button that rings the owner and starts it. */
export function SetupBand({ facts, name, onStart, starting, busy }: { facts: SetupFacts; name: string; onStart: () => void; starting: boolean; busy: boolean }) {
  const t = useT();
  const done = SETUP_STEPS.filter((step) => setupStepDone(facts, step)).length;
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
                <span key={step} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", setupStepDone(facts, step) ? "bg-[#7fe0a6]" : "bg-white/15")} />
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
          {facts.owner_phone ? (
            <CopyableText
              value={facts.owner_phone}
              className="shrink-0 text-[15px] font-semibold tabular-nums text-white/85 [grid-area:phone] hover:text-white [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-white/60"
              iconClassName="opacity-100"
            />
          ) : (
            <span className="text-[13px] text-white/65 [grid-area:phone]">{t("No phone on this shop", "ماكو رقم لهذا المتجر")}</span>
          )}
          <RingButton dial={ownerDialLink(facts.owner_phone)} onCall={facts.call !== null} onStart={onStart} starting={starting} busy={busy} />
        </div>
      </div>
    </section>
  );
}

/** Rings the owner. The first press also starts the call's clock; a shop without a number can still be logged. */
function RingButton({ dial, onCall, onStart, starting, busy }: { dial: string | null; onCall: boolean; onStart: () => void; starting: boolean; busy: boolean }) {
  const t = useT();
  if (onCall) {
    if (!dial) return null;
    return (
      <a href={dial} className={cn(RING, "border border-white/25 text-white hover:bg-white/10")}>
        <Phone className="h-4 w-4" aria-hidden="true" />
        {t("Call again", "اتصل مرة ثانية")}
      </a>
    );
  }
  const words = (
    <>
      {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <PhoneCall className="h-4 w-4" aria-hidden="true" />}
      {t("Start the call", "ابدي الاتصال")}
    </>
  );
  if (!dial) {
    return (
      <button type="button" className={START} disabled={busy} onClick={onStart}>
        {words}
      </button>
    );
  }
  return (
    <a
      href={dial}
      title={t("Rings the owner and starts the clock", "يتصل بصاحب المتجر ويبدي الوقت")}
      className={START}
      aria-disabled={busy}
      onClick={(e) => (busy ? e.preventDefault() : onStart())}
    >
      {words}
    </a>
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
