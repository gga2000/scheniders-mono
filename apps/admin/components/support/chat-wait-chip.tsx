"use client";

import { Clock } from "lucide-react";
import { supportWaitMinutes } from "@scheniders/shared/support-hours";
import { useConsoleLang } from "@/lib/console-lang";
import { spanWords } from "@/lib/format";
import { formatWait } from "@/lib/support";
import { cn } from "@/lib/utils";
import { waitTone } from "@/lib/wait-tone";

/** How long a chat has waited for us, coloured as every wait is (lib/wait-tone.ts). `short` is for the inbox's narrow list: "42 د" for «42 دقيقة». */
export function ChatWaitChip({ since, now, short = false }: { since: string; now: number; short?: boolean }) {
  const lang = useConsoleLang();
  const waited = short ? formatWait(since, now, lang) : spanWords(Math.max(1, Math.floor((now - Date.parse(since)) / 60_000)), lang);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        waitTone(supportWaitMinutes(Date.parse(since), now)),
      )}
    >
      <Clock className="h-3 w-3" aria-hidden="true" />
      <span className="name-dir">{waited}</span>
    </span>
  );
}
