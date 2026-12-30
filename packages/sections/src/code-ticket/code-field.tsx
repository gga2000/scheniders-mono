"use client";

import type { LocaleCode } from "@scheniders/shared";
import { cs } from "../cart_checkout.strings";
import { MaterialIcon } from "../helpers/primitives";
import { readsRtl } from "../helpers/reading";
import { cn } from "../helpers/utils";
import { useVoice } from "../helpers/voice";

/** A code that is not known: the field shakes its head, once. */
const CSS = `
@keyframes bk-code-refused {
  25% { translate: -5px 0; }
  60% { translate: 3px 0; }
  85% { translate: -1px 0; }
}
@media (prefers-reduced-motion: no-preference) {
  .bk-code-refused { animation: bk-code-refused var(--bk-duration-base, 250ms) ease-out; }
}
[data-bk-motion="reduce"] .bk-code-refused { animation: none; }
`;

/** Where a code is typed: one frame, with its button inside at the reading end. */
export function CodeField({
  id,
  statusId,
  locale,
  value,
  wrong,
  busy,
  onChange,
  onFocus,
  onApply,
}: {
  id: string;
  statusId: string;
  locale: LocaleCode;
  value: string;
  wrong: boolean;
  busy: boolean;
  onChange: (text: string) => void;
  onFocus: () => void;
  onApply: () => void;
}) {
  const rtl = readsRtl(locale);
  const voice = useVoice();
  const apply = voice(cs("promoApply", locale));
  return (
    <>
      <style href="bk-code-field" precedence="bk-sections">
        {CSS}
      </style>
      <div
        className={cn(
          "flex h-14 items-stretch gap-1 rounded-bk-input border-bk bg-bk-surface p-1.5 transition-colors duration-bk-fast focus-within:ring-2 motion-reduce:transition-none",
          wrong
            ? "bk-code-refused border-bk-danger focus-within:ring-bk-danger/25"
            : "border-bk-divider focus-within:border-bk-ink focus-within:ring-bk-focus",
          rtl && "flex-row-reverse",
        )}
      >
        <input
          id={id}
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={40}
          value={value}
          readOnly={busy}
          onFocus={onFocus}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            // The keyboard leaves, so the bill under it is seen.
            e.currentTarget.blur();
            onApply();
          }}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? statusId : undefined}
          placeholder={voice(cs("promoPlaceholder", locale))}
          className={cn(
            "min-w-0 flex-1 bg-transparent px-2.5 font-bk-body text-base font-bold tracking-[0.06em] text-bk-ink outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-bk-ink-faint",
            rtl && "text-right",
          )}
        />
        <button
          type="button"
          onClick={onApply}
          aria-busy={busy || undefined}
          className="flex min-w-[5rem] shrink-0 items-center justify-center rounded-[max(4px,calc(var(--bk-radius-input)-6px))] bg-bk-ink px-4 font-bk-body text-sm font-bold text-bk-surface transition-transform duration-bk-fast active:scale-[0.96] motion-reduce:transition-none"
        >
          {busy ? <MaterialIcon name="progress_activity" className="animate-spin text-xl motion-reduce:animate-none" /> : apply}
          {busy && <span className="sr-only">{apply}</span>}
        </button>
      </div>
    </>
  );
}
