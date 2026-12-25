// =====================================================================
// Section — countdown_announcement
// =====================================================================
// Slim dark countdown bar for the promo_bar slot: flame glyph + short
// label + ticking HH:MM:SS digits in small rounded boxes with tiny unit
// labels beneath. The clock counts to the end time the merchant set and the
// bar is gone once it passes; modes that restart on their own draw no clock
// (helpers/countdown.ts).
// Hydration-safe: the server and the first client render both show
// "--" placeholders; the real clock only starts ticking after mount, so
// SSR and hydration always agree regardless of server/client timezone
// skew — and nobody sees a fake "00:00:00" before the first tick.
// =====================================================================
// Client half of `countdown_announcement` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./countdown_announcement.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { useEffect, useState } from "react";
import type { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import type { ClientSectionContext } from "./_types";
import type { barBg, Props } from "./countdown_announcement";
import {
  countdownDraws,
  countdownRemainingMs,
  splitCountdown,
  type CountdownTick,
} from "./helpers/countdown";

/** Band colour + its contrast text read the brand-kit tokens so the bar
 *  stays on-palette (no hardcoded white). */
const BAR: Record<z.infer<typeof barBg>, { bg: string; fg: string }> = {
  secondary: {
    bg: "var(--bk-secondary, #3e3129)",
    fg: "var(--bk-on-secondary, #ffffff)",
  },
  ink: {
    bg: "var(--bk-ink, #1a1a1a)",
    fg: "var(--bk-surface, #ffffff)",
  },
};

/** Small flame glyph (Material "local_fire_department" path, inline). */
function FlameIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z" />
    </svg>
  );
}

/** SSR / pre-mount placeholder for a digit pair. */
const PLACEHOLDER = "--";

export function CountdownAnnouncement({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const locale = ctx.runtime.locale;
  const t = locale !== "en";
  const label = resolveI18n(props.label_i18n, locale);

  // A clock is drawn only for a real deadline: the end time the merchant
  // set, or a stored loop the merchant explicitly kept (`evergreen_clock`).
  // A midnight reset, a loop without the opt-in, or no date at all leave a
  // plain bar: the label stays, no clock.
  const keepLoop = props.evergreen_clock === true;
  const honest = countdownDraws(props.mode, props.ends_at, keepLoop);
  const isFixed = props.mode === "fixed_end";

  // `null` until mounted: the server and the hydrating client both render
  // "--" so the digits never mismatch; the interval fills real values.
  const [tick, setTick] = useState<CountdownTick | null>(null);
  // The offer's end time has passed (server time first, then the live clock).
  const [ended, setEnded] = useState(
    () =>
      honest &&
      isFixed &&
      countdownRemainingMs(props.mode, props.ends_at, props.duration_minutes, ctx.runtime.now, keepLoop) === 0,
  );
  useEffect(() => {
    if (!honest) return;
    const update = () => {
      const ms = countdownRemainingMs(
        props.mode,
        props.ends_at,
        props.duration_minutes,
        new Date(),
        keepLoop,
      );
      if (ms === null) return;
      setTick(splitCountdown(ms));
      if (isFixed && ms === 0) setEnded(true);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [honest, isFixed, keepLoop, props.mode, props.ends_at, props.duration_minutes]);

  // The offer is over: the bar announced it, so the bar goes with it.
  if (ended) return null;

  // The document is LTR in every locale (platform invariant), so the row
  // must read hours → minutes → seconds left to right.
  const units: { value: number | null; label: string }[] = [
    { value: tick?.hours ?? null, label: t ? "ساعات" : "Hours" },
    { value: tick?.minutes ?? null, label: t ? "دقائق" : "Mins" },
    { value: tick?.seconds ?? null, label: t ? "ثواني" : "Secs" },
  ];
  const band = BAR[props.bg];

  return (
    <div
      className="relative z-30 py-1.5"
      style={{ backgroundColor: band.bg, color: band.fg }}
      role="region"
      aria-label={t ? "وقت العرض" : "Offer countdown"}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4">
        {props.show_flame && <FlameIcon className="shrink-0" />}
        {label && (
          <span
            data-i18n-field="label_i18n"
            className="font-label font-bold text-xs sm:text-sm"
          >
            {label}
          </span>
        )}
        {/* A ticking clock must not be announced every second. */}
        {honest && (
        <span className="inline-flex items-start gap-1.5" aria-live="off">
          {units.map((u, i) => (
            <span key={u.label} className="inline-flex items-start gap-1.5">
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className="pt-0.5 font-bold text-xs sm:text-sm opacity-70"
                >
                  :
                </span>
              )}
              <span className="flex flex-col items-center">
                <span
                  className="min-w-[2rem] rounded-bk-input px-1 py-0.5 text-center font-bold text-xs sm:text-sm leading-tight tabular-nums"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--bk-surface, #ffffff) 14%, transparent)",
                  }}
                >
                  {u.value === null
                    ? PLACEHOLDER
                    : String(u.value).padStart(2, "0")}
                </span>
                <span className="mt-0.5 text-[11px] font-semibold leading-none opacity-70">
                  {u.label}
                </span>
              </span>
            </span>
          ))}
        </span>
        )}
      </div>
    </div>
  );
}
