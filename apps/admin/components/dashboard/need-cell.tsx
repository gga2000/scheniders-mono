import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import type { NeedState } from "@/components/dashboard/needs-you";
import { formatCount, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface Need {
  key: string;
  label: string;
  href: string;
  state: NeedState;
  /** What the number means, under its label. */
  note: string;
  /** wrong: something is broken or late (red). waiting: work that came in (amber). */
  tone: "wrong" | "waiting";
  /** Asks the number's read again. */
  onRetry: () => void;
}

const NUMBER_TONE: Record<Need["tone"], string> = { wrong: "text-red-300", waiting: "text-amber-300" };

/**
 * One number of the Dashboard's top row. The whole cell opens the place where
 * the work is; a number that could not be read says so and offers Try again.
 */
export function NeedCell({ need }: { need: Need }) {
  const { state } = need;
  const waits = state.kind === "count" && state.count > 0;
  const note =
    state.kind === "loading" ? "Reading" : state.kind === "count" && state.keptFrom !== null ? `Could not refresh, from ${formatTime(state.keptFrom)}` : need.note;
  const trouble = state.kind === "unknown" || (state.kind === "count" && state.keptFrom !== null);

  return (
    <div className="group relative flex min-w-0 items-center gap-3 px-5 py-3 transition-colors hover:bg-white/[0.06]">
      <span
        className={cn(
          "min-w-[1.25ch] shrink-0 text-[26px] font-bold leading-none tabular-nums",
          waits ? NUMBER_TONE[need.tone] : "text-white/70",
        )}
      >
        {state.kind === "count" ? formatCount(state.count) : state.kind === "loading" ? "…" : "?"}
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={need.href}
          className="block truncate text-[13px] font-semibold text-white outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-white/60"
          title={need.label}
        >
          {need.label}
        </Link>
        {state.kind === "failed" ? (
          <LoadFailedLine
            className="relative z-10 w-fit text-red-300 [&>button]:text-white"
            what="this number"
            onRetry={need.onRetry}
            retrying={state.retrying}
          />
        ) : (
          <p className={cn("truncate text-[13px]", trouble ? "text-red-300" : "text-white/65")} title={note}>
            {note}
          </p>
        )}
      </div>
      <ArrowUpRight className="h-4 w-4 shrink-0 text-white/40 transition-colors group-hover:text-white" aria-hidden />
    </div>
  );
}
