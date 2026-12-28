"use client";

// The arrows at the two sides of the product's photos, on a computer: on the
// stage (pdp_gallery.stage) and in the view that fills the screen (pdp_gallery.large).

import type { LocaleCode } from "@scheniders/shared";
import { VIEWER_STRINGS } from "./image-gallery-viewer-strings";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";

interface Props {
  /** The photo on show, and the last one. */
  at: number;
  last: number;
  locale: LocaleCode;
  onStep: (step: 1 | -1) => void;
}

export function PhotoArrows({ at, last, locale, onStep }: Props) {
  const rtl = readsRtl(locale);
  const words = VIEWER_STRINGS[locale === "en" ? "en" : "ar"];
  if (last < 1) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-4 top-1/2 z-10 hidden -translate-y-1/2 justify-between lg:flex",
        rtl && "flex-row-reverse",
      )}
    >
      {([-1, 1] as const).map((step) => (
        <button
          key={step}
          type="button"
          onClick={() => onStep(step)}
          disabled={step === 1 ? at === last : at === 0}
          aria-label={step === 1 ? words.next : words.prev}
          className={cn(
            "pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-bk-surface-alt text-bk-ink shadow-md focus-visible:outline-none focus-visible:ring-2 ring-bk-focus disabled:invisible",
            PRESSABLE,
          )}
        >
          <MaterialIcon name={(step === 1) === rtl ? "chevron_left" : "chevron_right"} className="text-2xl" />
        </button>
      ))}
    </div>
  );
}
