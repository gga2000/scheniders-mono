"use client";

import { Clock } from "lucide-react";
import { supportWaitMinutes } from "@scheniders/shared/support-hours";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { spanWords } from "@/lib/format";
import { formatWait } from "@/lib/support";
import { cn } from "@/lib/utils";
import { calmWaitInk, isLateWait, waitTone } from "@/lib/wait-tone";

/**
 * How long a chat has waited for us, coloured as every wait is
 * (lib/wait-tone.ts): "Waiting 42 min". `short` is for the inbox's narrow
 * list, a clock and "42 min". `lateOnly` is for My work: the filled label only
 * for a late one, plain words for the rest.
 */
export function ChatWaitChip({ since, now, short = false, lateOnly = false }: { since: string; now: number; short?: boolean; lateOnly?: boolean }) {
  const t = useT();
  const lang = useConsoleLang();
  const minutes = supportWaitMinutes(Date.parse(since), now);
  const waited = spanWords(Math.max(1, Math.floor((now - Date.parse(since)) / 60_000)), lang);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums",
        lateOnly && !isLateWait(minutes) ? calmWaitInk(minutes) : cn("rounded-full", lateOnly ? "h-6 px-2.5" : "px-2 py-0.5", waitTone(minutes)),
      )}
    >
      {short && <Clock className="h-3 w-3" aria-hidden="true" />}
      <span className="name-dir">{short ? formatWait(since, now, lang) : t(`Waiting ${waited}`, `ينتظر ${waited}`)}</span>
    </span>
  );
}
