import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TONE, type Tone } from "./tone";

/**
 * The console's card: white, round, a coloured strip on its left for the
 * item's state, like the merchant app's order card and the Subscription
 * cards. Who goes on the left, facts in the middle, actions on the right:
 * the caller lays out the inside.
 */
export function StripCard({
  tone,
  as: Tag = "article",
  className,
  innerClassName,
  children,
}: {
  tone: Tone;
  as?: "article" | "li" | "div";
  className?: string;
  innerClassName?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      className={cn(
        "@container flex items-stretch overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
        className,
      )}
    >
      <div className={cn("w-2.5 shrink-0", TONE[tone].strip)} aria-hidden="true" />
      <div className={cn("flex min-w-0 flex-1 items-center gap-4 px-4 py-3.5", innerClassName)}>{children}</div>
    </Tag>
  );
}
