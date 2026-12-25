"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "./reduced-motion";

/** The rows more than half under the box's lower edge. */
function rowsBelow(box: HTMLElement): number {
  const edge = box.getBoundingClientRect().bottom;
  return [...box.querySelectorAll("li")].filter((row) => {
    const { top, height } = row.getBoundingClientRect();
    return top + height / 2 > edge;
  }).length;
}

/**
 * A list that scrolls inside its card, once the card (a flex column) can grow
 * no further. While rows hide under its edge the last one fades out behind a
 * small button that says how many are left, so a cut row never looks like the
 * end of the list. The fade is short: over a row still to be used, it would
 * make its button look switched off.
 */
export function ScrollBox({ className, children }: { className?: string; children: ReactNode }) {
  const t = useT();
  const calm = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const count = () => setBelow(rowsBelow(el));
    count();
    el.addEventListener("scroll", count, { passive: true });
    if (typeof ResizeObserver === "undefined") return () => el.removeEventListener("scroll", count);
    // Both: the window can grow, and rows come and go.
    const watch = new ResizeObserver(count);
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", count);
      watch.disconnect();
    };
  }, []);

  return (
    <div className="relative flex min-h-0 flex-col">
      {/* The rows themselves fade: a cover drawn over them let a hair of text through at the card's edge. */}
      <div ref={box} className={cn("min-h-0 overflow-y-auto", below > 0 && "[mask-image:linear-gradient(to_top,transparent_40px,black_68px)]", className)}>
        <div>{children}</div>
      </div>
      {below > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <button
            type="button"
            onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.8, behavior: calm ? "auto" : "smooth" })}
            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 text-xs font-semibold text-foreground shadow-sm transition-colors hover:border-foreground/30"
          >
            {t(`${below} more below`, `بعد ${below} تحت`)}
            <ChevronDown className="h-3.5 w-3.5 text-foreground/65" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
