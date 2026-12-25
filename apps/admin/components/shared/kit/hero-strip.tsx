import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The dark band's ink, the menu's own; in dark mode, like the menu, a hairline sets it off from the page. */
export const INK_BAND = "bg-[#1E1E1E] text-white shadow-lg shadow-black/10 dark:ring-1 dark:ring-inset dark:ring-white/10";

/**
 * The dark band at the top of a page: the one thing the page is for, as a
 * sentence or a big number, then up to four more numbers (build plan, look
 * rule 1). Same ink as the menu, so a page reads as part of the frame.
 * Cells sit side by side from 1024 px and stack two by two below. From there
 * the room at the strip's two ends is the cells' own, so every number gets
 * the same width, and so the same size.
 */
export function HeroStrip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <section
      aria-label={label}
      className={cn(
        INK_BAND,
        "grid grid-cols-2 gap-x-4 gap-y-5 rounded-[28px] px-6 py-5 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:gap-0 lg:px-0",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** What a hero cell's note line says with its colour: good news, a warning, or plain. */
export type HeroNoteTone = "good" | "bad" | "plain";

const NOTE_TONE: Record<HeroNoteTone, string> = {
  good: "text-emerald-300",
  bad: "text-rose-300",
  plain: "text-white/60",
};

/**
 * One number in the band: its label names the window ("Orders, last hour"),
 * the value is big, the note says what the number means. The first cell has
 * no line on its left; every other one does, from 1024 px. In a narrow cell
 * the value is drawn smaller before it is cut.
 */
export function HeroCell({
  label,
  value,
  note,
  noteTone = "plain",
  wide = false,
  valueTitle,
  children,
}: {
  label: string;
  value?: ReactNode;
  /** The whole value on hover, when the value is not plain text (a CountUp): a cut value can always be read whole. */
  valueTitle?: string;
  note?: ReactNode;
  noteTone?: HeroNoteTone;
  /** The lead cell: twice the room, for a sentence instead of a number. */
  wide?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "@container min-w-0 lg:border-l lg:border-white/10 lg:px-6 lg:first:border-l-0",
        wide && "col-span-2 lg:col-span-2",
      )}
    >
      <p className="text-xs text-white/60">{label}</p>
      {value !== undefined && (
        <div
          className="name-dir mt-1 truncate text-[clamp(19px,21cqw,28px)] font-semibold leading-tight tabular-nums"
          title={valueTitle ?? (typeof value === "string" || typeof value === "number" ? String(value) : undefined)}
        >
          {value}
        </div>
      )}
      {children}
      {note && <p className={cn("mt-1 text-pretty text-xs", NOTE_TONE[noteTone])}>{note}</p>}
    </div>
  );
}
