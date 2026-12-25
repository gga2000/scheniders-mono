"use client";

import { CalendarClock, CalendarX } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDueTime } from "@/lib/format";
import type { WindowFacts } from "@/lib/shop-window-facts";
import { renewalOffWords } from "@/lib/support";

/**
 * When we call this shop next, once and with its reason. A shop that turned
 * its renewal off and was also promised a call has two times: one call answers
 * both, so the sooner one leads and a later promise stands small under it.
 */
export function NextCall({
  renewal,
  promised,
  formOpen,
}: {
  renewal: WindowFacts["renewal_call"];
  promised: WindowFacts["call_back"];
  /** The call form beside the card already says why the shop left. */
  formOpen: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const promise = promised && {
    due: Date.parse(promised.due_at),
    words: t(`We promised to call ${formatDueTime(promised.due_at)}`, `وعدناه نتصل ${formatDueTime(promised.due_at, new Date(), "ar")}`),
  };

  if (!renewal || formOpen) {
    if (!promise) return null;
    return (
      <p className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[13px] font-semibold text-[var(--ink-blue)] dark:bg-indigo-400/10">
        <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
        <span className="name-dir min-w-0">{promise.words}</span>
      </p>
    );
  }

  const promiseLeads = promise !== null && promise.due <= Date.parse(renewal.due_at);
  return (
    <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-[13px] text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" data-testid="renewal-call">
      <CalendarX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p>{renewalOffWords(renewal.topic, lang)}</p>
        <p className="font-semibold">
          {promiseLeads ? promise.words : t(`Call them ${formatDueTime(renewal.due_at)}`, `اتصل بيه ${formatDueTime(renewal.due_at, new Date(), "ar")}`)}
        </p>
        {promise && !promiseLeads && <p className="text-amber-900/75 dark:text-amber-200/75">{promise.words}</p>}
      </div>
    </div>
  );
}
