"use client";

import { Clock } from "lucide-react";
import { supportWaitMinutes } from "@scheniders/shared/support-hours";
import { useConsoleLang } from "@/lib/console-lang";
import { spanWords } from "@/lib/format";
import { formatWait } from "@/lib/support";
import { cn } from "@/lib/utils";
import { calmWaitInk, isLateWait, waitTone } from "@/lib/wait-tone";

/**
 * How long a chat has waited for us, coloured as every wait is
 * (lib/wait-tone.ts). `short` is for the inbox's narrow list: "42 د" for
 * «42 دقيقة». `lateOnly` keeps the label for a late one, words for the rest.
 */
export function ChatWaitChip({ since, now, short = false, lateOnly = false }: { since: string; now: number; short?: boolean; lateOnly?: boolean }) {
  const lang = useConsoleLang();
  const minutes = supportWaitMinutes(Date.parse(since), now);
  const waited = short ? formatWait(since, now, lang) : spanWords(Math.max(1, Math.floor((now - Date.parse(since)) / 60_000)), lang);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums",
        lateOnly && !isLateWait(minutes) ? calmWaitInk(minutes) : cn("rounded-full", lateOnly ? "h-6 px-2.5" : "px-2 py-0.5", waitTone(minutes)),
      )}
    >
      <Clock className="h-3 w-3" aria-hidden="true" />
      <span className="name-dir">{waited}</span>
    </span>
  );
}
