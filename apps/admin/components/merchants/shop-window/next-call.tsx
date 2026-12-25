"use client";

import { CalendarClock, CalendarX } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDueBefore, formatDueTime } from "@/lib/format";
import type { WindowFacts } from "@/lib/shop-window-facts";
import { stoppedRenewalWords } from "@/lib/support";

/**
 * When we call this shop next: one time to call, in bold, and why. A shop that
 * turned its renewal off and was also promised a call has two times; the
 * sooner one leads, and the later promise stands small under it with the
 * word that one call covers both.
 */
export function NextCall({
  renewal,
  promised,
  formOpen,
  now,
}: {
  renewal: WindowFacts["renewal_call"];
  promised: WindowFacts["call_back"];
  /** The call form beside the card already says why the shop left. */
  formOpen: boolean;
  now: Date;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const promise = promised && {
    due: Date.parse(promised.due_at),
    when: formatDueTime(promised.due_at, now, lang),
  };

  if (!renewal || formOpen) {
    if (!promise) return null;
    return (
      <p className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[13px] font-semibold text-[var(--ink-blue)] dark:bg-indigo-400/10">
        <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
        <span className="name-dir min-w-0">{t(`We promised to call ${promise.when}`, `وعدناه نتصل ${promise.when}`)}</span>
      </p>
    );
  }

  const due = Date.parse(renewal.due_at);
  const promiseLeads = promise !== null && promise.due <= due;
  const callBy =
    due <= now.getTime()
      ? t(`Call them now, it was due ${formatDueTime(renewal.due_at, now)}`, `اتصل بيه هسه، كان موعده ${formatDueTime(renewal.due_at, now, "ar")}`)
      : t(`Call them ${formatDueBefore(renewal.due_at, now)}`, `اتصل بيه ${formatDueBefore(renewal.due_at, now, "ar")}`);
  return (
    <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-[13px] text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" data-testid="renewal-call">
      <CalendarX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p>{stoppedRenewalWords(renewal.topic, lang)}</p>
        <p className="font-semibold">{promise && promiseLeads ? t(`We promised to call ${promise.when}`, `وعدناه نتصل ${promise.when}`) : callBy}</p>
        {promise && !promiseLeads && (
          <p className="text-amber-900/75 dark:text-amber-200/75">
            {t(`We also promised a call ${promise.when}. One call covers both.`, `ووعدناه باتصال ${promise.when}. اتصال واحد يكفي للشغلتين.`)}
          </p>
        )}
      </div>
    </div>
  );
}
