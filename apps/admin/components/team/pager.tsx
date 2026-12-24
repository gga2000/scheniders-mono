"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatCount } from "@/lib/format";

const ARROW =
  "rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-2 text-foreground/80 transition-colors hover:border-foreground/30 hover:text-foreground disabled:cursor-not-allowed disabled:text-foreground/30 disabled:hover:border-[var(--card-border)]";

/** The pages under a list of steps: the Activity log and a team member's steps. */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-3 pt-2">
      <button type="button" aria-label="Newer steps" onClick={() => onPage(page - 1)} disabled={page <= 1} className={ARROW}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="text-sm tabular-nums text-foreground/70">
        Page <span className="font-semibold text-foreground">{formatCount(page)}</span> of{" "}
        <span className="font-semibold text-foreground">{formatCount(pages)}</span>
      </span>
      <button type="button" aria-label="Older steps" onClick={() => onPage(page + 1)} disabled={page >= pages} className={ARROW}>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
