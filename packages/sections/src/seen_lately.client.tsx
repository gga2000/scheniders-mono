"use client";

// The browser half of `seen_lately`: the clear button. The products come
// from the server as children.

import { useState, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { Section } from "./helpers/primitives";
import { ShelfHeading } from "./helpers/shelf-heading";
import { useEarlyTap } from "./helpers/use-early-tap";

export function SeenLatelyClient({
  title,
  clear,
  clearLabel,
  cookie,
  locale,
  children,
}: {
  title: string;
  clear: string;
  clearLabel: string;
  /** SEEN_COOKIE. Not imported here: every page would ask for a script that
   *  does not exist (apps/storefront/scripts/page-files.mjs). */
  cookie: string;
  locale: LocaleCode;
  children: ReactNode;
}) {
  const [cleared, setCleared] = useState(false);
  const forget = () => {
    document.cookie = `${cookie}=; path=/; max-age=0; samesite=lax`;
    setCleared(true);
  };
  const earlyTap = useEarlyTap(forget);
  if (cleared) return null;
  return (
    <Section density="dense" className="pt-bk-section">
      <ShelfHeading
        title={title}
        locale={locale}
        action={
          <button
            type="button"
            aria-label={clearLabel}
            onClick={forget}
            {...earlyTap}
            className="-my-2 min-h-11 shrink-0 px-2 font-bk-body text-sm font-bold text-bk-ink-soft underline underline-offset-4"
          >
            {clear}
          </button>
        }
      />
      {children}
    </Section>
  );
}
