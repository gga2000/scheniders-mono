"use client";

import type { ReactNode } from "react";
import type { I18nString, LocaleCode } from "@scheniders/shared";
import { resolveI18n } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { SOFT_PRIMARY, SoftPrimaryBody } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OrderPageError } from "@/lib/order-page-view";
import { ERROR_LINE } from "./strings";

/** One thing the shopper can do, as a full-width row. */
export function ActionRow({
  icon,
  label,
  note,
  locale,
  onClick,
  quiet = false,
}: {
  icon: string;
  label: string;
  note?: string;
  locale: LocaleCode;
  onClick: () => void;
  /** The way out (cancel): plain text weight, no filled icon. */
  quiet?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-[56px] w-full items-center gap-3 px-4 py-2 transition-colors duration-bk-fast active:bg-bk-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bk-focus motion-reduce:transition-none",
        readingRowClass(locale),
      )}
    >
      <span
        aria-hidden="true"
        className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-bk-pill", quiet ? "text-bk-danger" : "bg-bk-ink/[0.06] text-bk-ink")}
      >
        <MaterialIcon name={icon} className="text-xl" />
      </span>
      <span className={cn("min-w-0 flex-1", readingTextClass(locale))}>
        <span className={cn("block font-bk-body text-[15px] font-bold", quiet && "text-bk-danger")}>{label}</span>
        {note ? <span className="block font-bk-body text-[13px] text-bk-ink-soft">{note}</span> : null}
      </span>
      <MaterialIcon name={readsRtl(locale) ? "chevron_left" : "chevron_right"} className="shrink-0 text-xl text-bk-ink-faint" />
    </button>
  );
}

/** A choice out of a few, one tap each. */
export function Choices<T extends string>({
  options,
  value,
  onPick,
  locale,
  label,
}: {
  options: readonly { value: T; label: string; note?: string }[];
  value: T | null;
  onPick: (value: T) => void;
  locale: LocaleCode;
  label: string;
}) {
  return (
    <fieldset>
      <legend className={cn("mb-2 block w-full font-bk-body text-[13px] font-bold text-bk-ink-soft", readingTextClass(locale))}>{label}</legend>
      <div className={cn("flex flex-wrap gap-2", readsRtl(locale) && "flex-row-reverse")}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onPick(o.value)}
            className={cn(
              "min-h-11 rounded-bk-input border-bk px-4 py-2 font-bk-body text-sm font-bold transition-colors duration-bk-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none",
              value === o.value ? "border-bk-ink bg-bk-ink text-bk-surface" : "border-bk-divider bg-bk-surface text-bk-ink",
            )}
          >
            {o.label}
            {o.note ? <span className="block text-xs font-normal opacity-80 tabular-nums"><bdi>{o.note}</bdi></span> : null}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The one main button of a panel, with the reason a try failed under it. */
export function SubmitRow({
  label,
  sub,
  busy,
  disabled = false,
  error,
  locale,
  onClick,
}: {
  label: string;
  sub?: ReactNode;
  busy: boolean;
  disabled?: boolean;
  error: OrderPageError | null;
  locale: LocaleCode;
  onClick?: () => void;
}) {
  return (
    <div className="mt-5">
      <button type={onClick ? "button" : "submit"} onClick={onClick} disabled={busy || disabled} aria-busy={busy || undefined} className={SOFT_PRIMARY}>
        <SoftPrimaryBody label={label} sub={sub} rtl={readsRtl(locale)} busy={busy} />
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-center font-bk-body text-sm font-bold text-bk-danger">
          {resolveI18n(ERROR_LINE[error], locale)}
        </p>
      ) : null}
    </div>
  );
}

export type Say = (text: I18nString) => string;
