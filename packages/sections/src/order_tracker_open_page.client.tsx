"use client";

import { useState } from "react";
import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { useStoreBase } from "./helpers/store-context";
import { SOFT_PRIMARY, SoftPrimaryBody } from "./helpers/soft-commerce";
import { readsRtl } from "./helpers/reading";

const OPEN_PAGE_LABEL: I18nString = { ar: "افتح صفحة طلبك", en: "Open your order", ku: "پەڕەی داواکارییەکەت بکەرەوە" };

/** After phone and order number matched: on to the order's own page. */
export function OpenOrderPage({
  letIn,
  locale,
}: {
  /** Asks the same lookup once more so the server can let this browser in;
   *  answers why not, or null once it may. */
  letIn: () => Promise<string | null>;
  locale: LocaleCode;
}) {
  const base = useStoreBase();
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
  return (
    <div className="mt-bk-md">
      <button type="button" onClick={() => void open()} disabled={busy} aria-busy={busy || undefined} className={SOFT_PRIMARY}>
        <SoftPrimaryBody label={resolveI18n(OPEN_PAGE_LABEL, locale)} rtl={readsRtl(locale)} busy={busy} />
      </button>
      {error && (
        <p role="alert" className="mt-bk-xs font-label text-sm font-bold text-bk-danger">
          {error}
        </p>
      )}
    </div>
  );
}
