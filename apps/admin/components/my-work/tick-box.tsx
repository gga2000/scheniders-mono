"use client";

import { Check, Loader2 } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

/** A task's tick: empty while it is open, green once it is done; pressing it again puts the task back on the list. */
export function TickBox({ done, busy, onTick }: { done: boolean; busy: boolean; onTick?: () => void }) {
  const t = useT();
  const words = done ? t("Put it back on the list", "رجّعها للقائمة") : t("Mark as done", "أشّرها خلصت");
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={words}
      title={onTick ? words : undefined}
      disabled={!onTick || busy}
      onClick={onTick}
      // On a phone the box keeps its size and the thumb gets 44 px.
      className="group/tick flex h-8 w-8 shrink-0 items-center justify-center rounded-lg disabled:cursor-default max-sm:-m-1.5 max-sm:h-11 max-sm:w-11"
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors",
          done
            ? "border-emerald-500 bg-emerald-500 text-white group-enabled/tick:group-hover/tick:border-emerald-600 group-enabled/tick:group-hover/tick:bg-emerald-600"
            : "border-amber-500/70 bg-white group-enabled/tick:group-hover/tick:bg-amber-100 dark:bg-transparent",
        )}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : done ? <Check className="h-4 w-4" /> : null}
      </span>
    </button>
  );
}
