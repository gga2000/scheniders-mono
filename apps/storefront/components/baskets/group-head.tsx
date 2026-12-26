import type { ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { Faces } from "@scheniders/sections/group-basket/faces";
import { readingRowClass, readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";

/** Whose basket it is, everybody in it, and one line about it. */
export function GroupHead({ title, names, line, locale }: { title: string; names: readonly string[]; line: ReactNode; locale: LocaleCode }) {
  return (
    <>
      <div className={cn("flex items-center justify-between gap-4", readingRowClass(locale))}>
        <h1 className={cn("min-w-0 text-balance font-bk-display text-[28px] font-black leading-[1.2]", readingTextClass(locale))}>{title}</h1>
        <Faces names={names} rtl={readsRtl(locale)} ring="border-bk-surface" />
      </div>
      <p className={cn("mb-1.5 mt-0.5 text-pretty font-bk-body text-[15px] text-bk-ink-soft", readingTextClass(locale))}>{line}</p>
    </>
  );
}
