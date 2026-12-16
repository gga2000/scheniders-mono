import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE, type Tone } from "./tone";

const SIZE = { sm: "h-8 w-8 rounded-lg", md: "h-10 w-10 rounded-xl" } as const;

/** An icon on a soft square of its tone: the mark at the start of a row or card. */
export function IconTile({ icon: Icon, tone, size = "md" }: { icon: LucideIcon; tone: Tone; size?: keyof typeof SIZE }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center", SIZE[size], TONE[tone].soft)} aria-hidden="true">
      <Icon className={size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]"} />
    </span>
  );
}
