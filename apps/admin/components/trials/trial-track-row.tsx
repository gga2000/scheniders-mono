"use client";

import Link from "next/link";
import { CircleCheck, MessageCircle, Phone, Store } from "lucide-react";
import { StripCard, ToneChip, type Tone } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { ORDERS_AR, countAr, formatCount } from "@/lib/format";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import type { StaffTextOverrides } from "@/lib/staff-texts";
import { EXIT_REASON_LABEL, exitReasonSchema } from "@/lib/trial-numbers";
import {
  STEP_LABEL,
  TRACK_DAYS,
  gapText,
  storeGaps,
  stuckStep,
  trackState,
  trialDay,
  trialMessage,
  undatedSteps,
  type TrackState,
  type TrialTrack,
} from "@/lib/trial-tracks";
import { cn } from "@/lib/utils";
import { STEP_ICON } from "./trial-step-icons";
import { TrialTrackLine } from "./trial-track";
import { ExitReasonPicker } from "./exit-reason-picker";

const STATE_TONE: Record<TrackState, Tone> = {
  on_track: "green",
  stuck: "amber",
  ends_today: "red",
  ended: "red",
  locked: "red",
};

/** The button staff press for a shop's state, and its words. */
const ACTION: Record<TrackState, { en: string; ar: string }> = {
  stuck: { en: "Message this step", ar: "دز عن هالخطوة" },
  on_track: { en: "Say hello", ar: "سلّم عليه" },
  ends_today: { en: "Ask to subscribe", ar: "اطلب الاشتراك" },
  ended: { en: "Ask to subscribe", ar: "اطلب الاشتراك" },
  locked: { en: "Ask to subscribe", ar: "اطلب الاشتراك" },
};

function stateChip(track: TrialTrack, state: TrackState, lang: "en" | "ar"): string {
  const ar = lang === "ar";
  switch (state) {
    case "on_track":
      return ar ? `ماشي زين · ${countAr(track.orders, ORDERS_AR)}` : `On track · ${formatCount(track.orders)} order${track.orders === 1 ? "" : "s"}`;
    case "stuck": {
      const step = stuckStep(track);
      return step ? (ar ? `واكف: ${STEP_LABEL[step].ar}` : `Stuck: ${STEP_LABEL[step].en}`) : ar ? "واكف" : "Stuck";
    }
    case "ends_today":
      return ar ? "تخلص اليوم" : "Ends today";
    case "ended":
      return ar ? "التجربة خلصت، ما دفع" : "Trial ended, not paid";
    case "locked":
      return ar ? "مقفول، ما دفع" : "Locked, not paid";
  }
}

/**
 * One shop on its trial (build plan screen 2): who it is, which day it is
 * on, its 7-day track, where it stands with the store check under it, and
 * the one message that fits, sent from the staff member's own WhatsApp.
 * A shop whose trial ended gets "Why did it leave?".
 */
export function TrialTrackRow({
  track,
  now,
  overrides,
  canMarkLeft,
}: {
  track: TrialTrack;
  now: Date;
  overrides?: StaffTextOverrides;
  canMarkLeft: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const state = trackState(track, now);
  const tone = STATE_TONE[state];
  const day = Math.min(trialDay(track.created_at, now), TRACK_DAYS);
  const pastTrack = trialDay(track.created_at, now) > TRACK_DAYS;
  const gaps = storeGaps(track.check);
  const undated = undatedSteps(track);
  const number = ownerWhatsAppNumber(track.owner_phone);
  const action = ACTION[state];
  const ended = state === "ended" || state === "locked";
  const reason = track.exit_reason ? exitReasonSchema.safeParse(track.exit_reason.reason) : null;
  const name = track.name?.trim() || t("Unnamed shop", "متجر بلا اسم");

  return (
    <StripCard tone={tone} innerClassName="flex-wrap gap-x-3 gap-y-3 @min-[930px]:flex-nowrap @min-[1060px]:gap-x-5">
      {/* Who */}
      <div className="flex w-[160px] shrink-0 @max-[930px]:w-[220px] @min-[1060px]:w-[220px] items-center gap-2.5">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-bold",
            tone === "green" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300" : "bg-foreground/[0.06] text-foreground/80",
          )}
          aria-hidden="true"
        >
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <Link
            href={`/merchants/${track.tenant_id}`}
            className="name-dir block truncate text-left text-[15px] font-bold leading-tight text-foreground hover:underline"
            title={name}
          >
            {name}
          </Link>
          <p className="mt-0.5 text-[13px] tabular-nums text-foreground/70">#{track.display_id}</p>
        </div>
      </div>

      {/* Day */}
      <div className="w-[56px] shrink-0">
        <p className="text-[13px] text-foreground/60">{t("Day", "اليوم")}</p>
        <p className="name-dir text-left text-[15px] font-bold tabular-nums text-foreground">
          {pastTrack ? t(`${TRACK_DAYS}+`, `${TRACK_DAYS}+`) : t(`${day} of ${TRACK_DAYS}`, `${day} من ${TRACK_DAYS}`)}
        </p>
      </div>

      {/* Track */}
      <div className="min-w-[260px] flex-1">
        <TrialTrackLine track={track} now={now} />
        {undated.length > 0 && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-foreground/60">
            <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Also done, day not recorded:", "خلص هم، اليوم ما مسجل:")}
            {undated.map((key) => {
              const Icon = STEP_ICON[key];
              return (
                <span key={key} className="inline-flex items-center gap-1 text-foreground/80">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {STEP_LABEL[key][lang]}
                </span>
              );
            })}
          </p>
        )}
      </div>

      {/* Where it stands, and the store check */}
      <div className="w-[186px] shrink-0 space-y-1.5 @max-[930px]:w-[230px] @min-[1060px]:w-[230px]">
        <ToneChip tone={tone}>{stateChip(track, state, lang)}</ToneChip>
        {gaps.length === 0 ? (
          <p className="flex items-center gap-1.5 text-[13px] text-[var(--ink-green)]">
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Store check: nothing missing", "فحص المتجر: ماكو نقص")}
          </p>
        ) : (
          <p
            className="flex items-start gap-1.5 text-[13px] text-foreground/75"
            title={gaps.map((g) => gapText(g, lang)).join(" · ")}
          >
            <Store className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-amber)]" aria-hidden="true" />
            <span className="line-clamp-2">
              {t("Store check: ", "فحص المتجر: ")}
              {gaps.map((g) => gapText(g, lang)).join(" · ")}
            </span>
          </p>
        )}
        {reason?.success && (
          <p className="text-[13px] text-foreground/70">
            {t("Left: ", "ليش طلع: ")}
            <span className="font-semibold text-foreground">{EXIT_REASON_LABEL[reason.data][lang]}</span>
          </p>
        )}
      </div>

      {/* What to do */}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 @min-[930px]:w-[160px] @min-[930px]:flex-col @min-[930px]:items-stretch @min-[1060px]:w-[168px]">
        {number ? (
          <a
            href={whatsAppChatLink(number, trialMessage(track, now, overrides))}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-colors",
              ended
                ? "bg-[#1E1E1E] text-white hover:bg-black dark:bg-white dark:text-[#1E1E1E]"
                : "bg-emerald-700 text-white hover:bg-emerald-800",
            )}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {action[lang]}
          </a>
        ) : (
          <span className="text-[13px] text-foreground/60">{t("No WhatsApp number", "ماكو رقم واتساب")}</span>
        )}
        {(track.owner_phone || (ended && canMarkLeft)) && (
          <div className="flex items-center gap-1.5">
            {track.owner_phone && (
              <a
                href={`tel:${track.owner_phone}`}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] px-2.5 py-1.5 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/5"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Call", "اتصل")}
              </a>
            )}
            {ended && canMarkLeft && (
              <ExitReasonPicker compact tenantId={track.tenant_id} shopName={name} current={reason?.success ? reason.data : null} />
            )}
          </div>
        )}
      </div>
    </StripCard>
  );
}
