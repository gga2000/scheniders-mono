import { STATE_FACTS, type SubscriptionState } from "@/lib/subscription-desk";
import { cn } from "@/lib/utils";

/** One colour per tone, light and dark, shared by the chips, the pills and the card's edge. */
export const TONE = {
  red: { soft: "bg-red-100 text-red-800 dark:bg-red-400/15 dark:text-red-300", edge: "border-l-red-500", ring: "ring-red-600" },
  amber: { soft: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300", edge: "border-l-amber-500", ring: "ring-amber-600" },
  blue: { soft: "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300", edge: "border-l-indigo-400", ring: "ring-indigo-600" },
  green: { soft: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300", edge: "border-l-emerald-500", ring: "ring-emerald-600" },
  violet: { soft: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300", edge: "border-l-violet-500", ring: "ring-violet-600" },
  grey: { soft: "bg-foreground/5 text-foreground/80", edge: "border-l-foreground/20", ring: "ring-foreground/60" },
} as const;

export function StatePill({ state, className }: { state: SubscriptionState; className?: string }) {
  const facts = STATE_FACTS[state];
  return (
    <span
      title={facts.hint}
      className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap", TONE[facts.tone].soft, className)}
    >
      {facts.label}
    </span>
  );
}
