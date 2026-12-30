"use client";

import type { ReactNode } from "react";
import type { I18nString, LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { SOFT_PRIMARY, SoftPrimaryBody } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import { useSay } from "@scheniders/sections/helpers/voice";
import type { OrderPageError } from "@/lib/order-page-view";
import { ERROR_LINE } from "./strings";

export interface Action {
  icon: string;
  label: string;
  note?: string;
  onClick: () => void;
}

/** What the shopper can do here: tiles side by side, or one full-width row when it is a single thing. */
export function Actions({ actions, locale }: { actions: readonly Action[]; locale: LocaleCode }) {
  if (actions.length === 0) return null;
  if (actions.length === 1) return <ActionRow {...actions[0]} locale={locale} />;
  return (
    <div className={cn("flex flex-wrap gap-2.5", readsRtl(locale) && "flex-row-reverse")}>
      {actions.map((a) => (
        <button key={a.label} type="button" onClick={a.onClick} className={cn(ACTION, "flex min-h-[112px] grow flex-col items-center justify-start gap-2 px-2 py-3.5 text-center", actions.length === 3 ? "basis-[30%]" : "basis-[45%]")}>
          <ActionIcon name={a.icon} />
          <span className="text-balance font-bk-body text-sm font-bold leading-snug">
            {a.label}
            {a.note ? <span className="block text-[13px] font-normal text-bk-ink-soft">{a.note}</span> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

const ACTION =
  "rounded-bk-card border-bk border-bk-divider bg-bk-surface text-bk-ink transition-[transform,background-color] duration-bk-fast active:scale-[0.98] active:bg-bk-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none";

function ActionIcon({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-bk-pill bg-bk-ink/[0.06]">
      <MaterialIcon name={name} className="text-[22px]" />
    </span>
  );
}

function ActionRow({ icon, label, note, locale, onClick }: Action & { locale: LocaleCode }) {
  return (
    <button type="button" onClick={onClick} className={cn(ACTION, "flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5", readingRowClass(locale))}>
      <ActionIcon name={icon} />
      <span className={cn("min-w-0 flex-1", readingTextClass(locale))}>
        <span className="block font-bk-body text-[15px] font-bold">{label}</span>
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
  const t = useSay(locale);
  return (
    <div className="mt-5">
      <button type={onClick ? "button" : "submit"} onClick={onClick} disabled={busy || disabled} aria-busy={busy || undefined} className={SOFT_PRIMARY}>
        <SoftPrimaryBody label={label} sub={sub} rtl={readsRtl(locale)} busy={busy} />
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-center font-bk-body text-sm font-bold text-bk-danger">
          {t(ERROR_LINE[error])}
        </p>
      ) : null}
    </div>
  );
}

export type Say = (text: I18nString) => string;
