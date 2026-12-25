import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { TONE, type Tone } from "@/components/shared/kit";
import { cn } from "@/lib/utils";

/** Between two parts of one line. The dot holds on to the words before it, so no line starts with a dot. */
export const DOT = "\u00a0· ";

/** One line of the list: a mark, the shop and what to do, a time chip and its buttons. On a phone the words take the whole width, the chip and the buttons go under them. */
export function TodoLine({
  mark,
  highlight,
  title,
  titleText,
  line,
  lineText,
  side,
  action,
}: {
  mark: ReactNode;
  highlight?: boolean;
  title: ReactNode;
  titleText: string;
  line?: ReactNode;
  lineText?: string;
  side?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-x-3 gap-y-2.5 rounded-xl px-3 py-2.5 transition-colors max-sm:flex-wrap",
        highlight
          ? "border border-amber-300 bg-amber-50 dark:border-amber-400/40 dark:bg-amber-400/10"
          : "border border-[var(--card-border)] bg-[var(--card-bg)] hover:bg-foreground/[0.03]",
      )}
    >
      {mark}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 truncate text-[14px] font-semibold text-foreground" title={titleText}>
          {title}
        </div>
        {line && (
          <div className="name-dir mt-0.5 text-[13px] text-foreground/70 max-sm:line-clamp-3 sm:truncate" title={lineText}>
            {line}
          </div>
        )}
      </div>
      {(side || action) && (
        <div className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:shrink max-sm:flex-wrap max-sm:gap-2">
          {side}
          {action && <div className="ms-auto flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
    </li>
  );
}

/** What kind of work the row is, by its icon. Coloured only when it must be looked at first. */
export function KindMark({ icon: Icon, tone = "grey" }: { icon: LucideIcon; tone?: Tone }) {
  return (
    <span aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONE[tone].soft)}>
      <Icon className="h-4 w-4" />
    </span>
  );
}

/** "#100181", its own item: inside an Arabic line the sign jumped to the far end. */
export function ShopNumber({ number }: { number: number }) {
  return (
    <span lang="en" className="shrink-0 text-[13px] font-normal tabular-nums text-foreground/70">
      #{number}
    </span>
  );
}

export function ShopName({ name, number }: { name: string; number: number | null }) {
  return (
    <>
      <span className="name-dir min-w-0 truncate" title={name}>
        {name}
      </span>
      {number !== null && <ShopNumber number={number} />}
    </>
  );
}
