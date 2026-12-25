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

const START = cn(BUTTON_SHAPE, "bg-white text-[#1E1E1E] hover:bg-white/90");

/** Who is on the phone: the shop, how far it is, the call's clock, and the one button that rings the owner and starts it. */
export function SetupBand({ facts, name, onStart, starting, busy }: { facts: SetupFacts; name: string; onStart: () => void; starting: boolean; busy: boolean }) {
  const t = useT();
  const done = SETUP_STEPS.filter((step) => setupStepDone(facts, step)).length;
  const dial = ownerDialLink(facts.owner_phone);
  const start = (
    <>
      {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <PhoneCall className="h-4 w-4" aria-hidden="true" />}
      {t("Start the call", "ابدي الاتصال")}
    </>
  );
  return (
    <section aria-label={name} className={cn(INK_BAND, "flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[24px] px-6 py-5 max-sm:px-5")}>
      <div className="min-w-0 flex-1 basis-[220px]">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[20px] font-semibold" title={name}>{name}</span>
          {facts.display_id !== null && <span className="shrink-0 text-[13px] tabular-nums text-white/65">#{facts.display_id}</span>}
        </p>
        <div className="mt-2.5 flex items-center gap-3">
          <div className="flex w-full max-w-[220px] gap-1" role="img" aria-label={t(`${done} of ${SETUP_STEPS.length} done`, `${done} من ${SETUP_STEPS.length}`)}>
            {SETUP_STEPS.map((step) => (
              <span key={step} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", setupStepDone(facts, step) ? "bg-[#7fe0a6]" : "bg-white/15")} />
            ))}
          </div>
          <span className="shrink-0 text-[13px] tabular-nums text-white/65" aria-hidden="true">
            <CountUp value={done} format={(n) => String(n)} />/{SETUP_STEPS.length}
          </span>
        </div>
      </div>

      {facts.call ? <CallTimer startedAt={facts.call.started_at} by={facts.call.admin_name} /> : <LastCall at={facts.last_finished_at} />}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {facts.owner_phone ? (
          <CopyableText
            value={facts.owner_phone}
            className="text-[15px] font-semibold tabular-nums text-white/85 hover:text-white [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-white/60"
            iconClassName="opacity-100"
          />
        ) : (
          <span className="text-[13px] text-white/65">{t("No phone on this shop", "ماكو رقم لهذا المتجر")}</span>
        )}
        {facts.call ? (
          dial && (
            <a href={dial} className={cn(BUTTON_SHAPE, "border border-white/25 text-white hover:bg-white/10")}>
              <Phone className="h-4 w-4" aria-hidden="true" />
              {t("Ring again", "اتصل مرة ثانية")}
            </a>
          )
        ) : dial ? (
          <a
            href={dial}
            title={t("Rings the owner and starts the clock", "يتصل بصاحب المتجر ويبدي الوقت")}
            className={START}
            aria-disabled={busy}
            onClick={(e) => (busy ? e.preventDefault() : onStart())}
          >
            {start}
          </a>
        ) : (
          <button type="button" className={START} disabled={busy} onClick={onStart}>
            {start}
          </button>
        )}
      </div>
    </section>
  );
}

function CallTimer({ startedAt, by }: { startedAt: string; by: string }) {
  const t = useT();
  const tick = useLiveTick(1000);
  return (
    <div>
      <p className="text-[13px] text-white/65">{t(`${by} is on the call`, `على الخط: ${by}`)}</p>
      <p className="text-[26px] font-semibold leading-tight tabular-nums">{callClock(startedAt, new Date(tick))}</p>
    </div>
  );
}

function LastCall({ at }: { at: string | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const tick = useLiveTick(60_000);
  if (!at) return null;
  const when = formatWhen(at, new Date(tick), lang);
  return <p className="text-[13px] text-white/65">{t(`Last set-up call ${when}`, `آخر اتصال تجهيز ${when}`)}</p>;
}
