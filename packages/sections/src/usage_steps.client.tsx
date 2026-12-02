"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { beautyString } from "./helpers/beauty-strings";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";

export function UsageStepsClient({
  heading,
  morning,
  night,
  locale,
}: {
  heading: string;
  morning: string[];
  night: string[];
  locale: LocaleCode;
}) {
  const both = morning.length > 0 && night.length > 0;
  const [when, setWhen] = useState<"am" | "pm">(morning.length > 0 ? "am" : "pm");
  const steps = when === "am" ? morning : night;
  const rtl = readsRtl(locale);

  return (
    <section data-usage-steps className="px-bk-md py-bk-md">
      {/* The product page's buy column. The document is LTR in every
          locale, so in Arabic the block takes a right-to-left direction of
          its own: the switch starts on the right with «الصبح», and each step
          number sits before its words on the right. */}
      <div className={cn("mx-auto max-w-xl", rtl && "[direction:rtl] text-right")}>
        {heading && <h2 className="mb-bk-sm font-bk-display text-xl font-black text-bk-ink text-balance">{heading}</h2>}
        {both && (
          <div
            role="group"
            aria-label={heading || undefined}
            className="mb-bk-sm inline-flex gap-1 rounded-full p-1"
            style={{ backgroundColor: "var(--bk-surface-alt, #f7efe9)" }}
          >
            {(["am", "pm"] as const).map((w) => (
              <button
                key={w}
                type="button"
                data-usage-when={w}
                aria-pressed={when === w}
                onClick={() => setWhen(w)}
                className={cn("min-h-11 rounded-full px-bk-md font-bk-body text-sm font-bold", PRESSABLE)}
                style={
                  when === w
                    ? { backgroundColor: "var(--bk-ink, #2b1f23)", color: "var(--bk-surface, #fffcfa)" }
                    : { color: "var(--bk-ink, #2b1f23)" }
                }
              >
                {beautyString(w === "am" ? "morning" : "night", locale)}
              </button>
            ))}
          </div>
        )}
        <ol className="flex flex-col gap-bk-xs">
          {steps.map((step, i) => (
            <li
              key={`${when}-${i}`}
              className="flex items-center gap-bk-sm p-bk-sm"
              style={{
                backgroundColor: "var(--bk-surface-alt, #f7efe9)",
                borderRadius: "calc(var(--bk-radius-card, 1.75rem) - 0.5rem)",
              }}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bk-display text-sm font-black tabular-nums"
                style={{ backgroundColor: "var(--bk-surface, #fffcfa)", color: "var(--bk-ink, #2b1f23)" }}
              >
                {i + 1}
              </span>
              <span className="font-bk-body text-sm leading-snug text-bk-ink">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
