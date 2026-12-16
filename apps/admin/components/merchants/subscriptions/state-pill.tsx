"use client";

import { BadgeCheck, Building2, CirclePause, DoorOpen, Gift, Hourglass, Lock, RefreshCwOff, Wallet, type LucideIcon } from "lucide-react";
import { stateFacts, type SubscriptionState } from "@/lib/subscription-desk";
import { useConsoleLang } from "@/lib/console-lang";
import { cn } from "@/lib/utils";
import { TONE } from "@/components/shared/kit/tone";

/** One colour per tone, light and dark: the kit's table, shared by the chips, the pills and the card's strip. */
export { TONE };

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
