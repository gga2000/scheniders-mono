"use client";

import { useState } from "react";
import type { I18nString, LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "./helpers/primitives";
import { useStoreBase } from "./helpers/store-context";
import { SOFT_PRIMARY, SOFT_QUIET, SoftPrimaryBody } from "./helpers/soft-commerce";
import { readingRowClass, readsRtl } from "./helpers/reading";
import { cn } from "./helpers/utils";
import { useSay } from "./helpers/voice";

const OPEN_PAGE_LABEL: I18nString = { ar: "افتح صفحة طلبك", en: "Open your order", ku: "پەڕەی داواکارییەکەت بکەرەوە" };

/** After phone and order number matched: on to the order's own page. */
export function OpenOrderPage({
  letIn,
  locale,
  quiet = false,
}: {
  /** Asks the same lookup once more so the server can let this browser in;
   *  answers why not, or null once it may. */
  letIn: () => Promise<string | null>;
  locale: LocaleCode;
  /** Another button above is the page's main one. */
  quiet?: boolean;
}) {
  const base = useStoreBase();
  const say = useSay(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setBusy(true);
    setError(null);
    const refused = await letIn();
    if (refused === null) {
      window.location.assign(`${base}/my-order`);
      return;
    }
    setBusy(false);
    setError(refused);
  };
  const label = say(OPEN_PAGE_LABEL);
  const rtl = readsRtl(locale);
  return (
    <div className="mt-bk-md">
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy}
        aria-busy={busy || undefined}
        className={quiet ? cn(SOFT_QUIET, readingRowClass(locale)) : SOFT_PRIMARY}
      >
        {quiet ? (
          <>
            <bdi>{label}</bdi>
            <MaterialIcon
              name={busy ? "progress_activity" : rtl ? "arrow_back" : "arrow_forward"}
              className={cn("!text-xl", busy && "animate-spin motion-reduce:animate-none")}
            />
          </>
        ) : (
          <SoftPrimaryBody label={label} rtl={rtl} busy={busy} />
        )}
      </button>
      {error && (
        <p role="alert" className="mt-bk-xs font-label text-sm font-bold text-bk-danger">
          {error}
        </p>
      )}
    </div>
  );
}
