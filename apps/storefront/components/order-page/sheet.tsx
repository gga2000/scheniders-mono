"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import { useSay } from "@scheniders/sections/helpers/voice";
import { S } from "./strings";

/** A panel from the bottom of the phone; the browser's own dialog, so focus
 *  stays inside and Back/Esc closes it. */
export function Sheet({
  title,
  locale,
  onClose,
  full = false,
  children,
}: {
  title: string;
  locale: LocaleCode;
  onClose: () => void;
  /** The whole screen, for the card held up to the driver. */
  full?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const say = useSay(locale);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "m-0 w-full max-w-none overflow-y-auto overscroll-contain bg-bk-surface p-0 text-bk-ink backdrop:bg-black/50 motion-safe:animate-[bk-fade-up_200ms_ease-out]",
        full ? "h-dvh max-h-none" : "mt-auto max-h-[88dvh] rounded-t-3xl sm:mx-auto sm:mb-auto sm:max-w-md sm:rounded-3xl",
      )}
    >
      <div className="mx-auto max-w-md px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <div className={cn("sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 bg-bk-surface px-4 py-2", readingRowClass(locale))}>
          <h2 className={cn("font-bk-display text-xl font-black", readingTextClass(locale))}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={say(S.close)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-bk-pill bg-bk-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
          >
            <MaterialIcon name="close" className="text-xl" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
