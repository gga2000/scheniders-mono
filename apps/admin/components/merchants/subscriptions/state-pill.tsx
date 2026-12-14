"use client";

import { BadgeCheck, Building2, CirclePause, DoorOpen, Gift, Hourglass, Lock, RefreshCwOff, Wallet, type LucideIcon } from "lucide-react";
import { stateFacts, type SubscriptionState } from "@/lib/subscription-desk";
import { useConsoleLang } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

/** One colour per tone, light and dark, shared by the chips, the pills and the card's strip. */
export const TONE = {
  red: { soft: "bg-red-100 text-red-800 dark:bg-red-400/15 dark:text-red-300", strip: "bg-rose-300 dark:bg-rose-400/60", ring: "ring-red-600" },
  amber: { soft: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300", strip: "bg-amber-300 dark:bg-amber-400/60", ring: "ring-amber-600" },
  blue: { soft: "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300", strip: "bg-indigo-200 dark:bg-indigo-400/50", ring: "ring-indigo-600" },
  green: { soft: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300", strip: "bg-emerald-300 dark:bg-emerald-400/60", ring: "ring-emerald-600" },
  violet: { soft: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300", strip: "bg-violet-300 dark:bg-violet-400/60", ring: "ring-violet-600" },
  grey: { soft: "bg-foreground/5 text-foreground/80", strip: "bg-foreground/15", ring: "ring-foreground/60" },
} as const;

/** The state's icon, as an order status has one in the merchant app. */
const STATE_ICON: Readonly<Record<SubscriptionState, LucideIcon>> = {
  unpaid_locked: Lock,
  trial_unpaid: Lock,
  renew_short: Wallet,
  trial_ending: Hourglass,
  renewal_off: RefreshCwOff,
  trial: Hourglass,
  free: Gift,
  paying: BadgeCheck,
  on_hold: CirclePause,
  internal: Building2,
  left: DoorOpen,
};

export function StatePill({ state, className }: { state: SubscriptionState; className?: string }) {
  const facts = stateFacts(state, useConsoleLang());
  const Icon = STATE_ICON[state];
  return (
    <span
      title={facts.hint}
      className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap", TONE[facts.tone].soft, className)}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {facts.label}
    </span>
  );
}
