import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { SECTION_TINT, type SectionTint } from "./ui";

/** A card's title: a small tinted icon tile, the name, and a quiet aside on the right. */
export function SectionTitle({
  icon: Icon,
  tint,
  children,
  aside,
}: {
  icon: LucideIcon;
  tint: SectionTint;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-2.5 flex min-h-6 items-center gap-2">
      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px]", SECTION_TINT[tint])}>
        <Icon className="h-3.5 w-3.5" aria-hidden />
      </span>
      <h3 className="text-[13px] font-bold text-foreground/85">{children}</h3>
      {aside && <span className="ml-auto text-[13px] text-foreground/70 tabular-nums">{aside}</span>}
    </div>
  );
}
