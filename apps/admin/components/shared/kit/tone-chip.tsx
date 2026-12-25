import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TONE, type Tone } from "./tone";

/** A short state word on a soft colour ("Running", "Login refused"), with an icon when the state has one. */
export function ToneChip({
  tone,
  icon: Icon,
  title,
  className,
  children,
}: {
  tone: Tone;
  icon?: LucideIcon;
  /** The longer sentence a pointer shows. */
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", TONE[tone].soft, className)}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {/* Its own direction, or "2 من 5" is drawn with the 2 at the wrong end. */}
      {typeof children === "string" ? <span className="name-dir">{children}</span> : children}
    </span>
  );
}
