import { SUPPORT_REPLY_MINUTES } from "@scheniders/shared/support-hours";

/** Minutes of support hours after which a wait is red: a support chat and a receipt alike. */
export const LATE_WAIT_MINUTES = 15;

/**
 * Wait colour, from minutes counted in support hours (a night message or
 * receipt starts at 9 AM): calm inside the 5-minute promise, amber once it is
 * broken, red after 15. The support inbox and the receipts on Payments share it.
 */
export function waitTone(minutes: number): string {
  if (minutes >= LATE_WAIT_MINUTES) return "bg-red-500/15 text-[var(--ink-red)]";
  if (minutes >= SUPPORT_REPLY_MINUTES) return "bg-amber-500/15 text-[var(--ink-amber)]";
  return "bg-foreground/5 text-foreground/70";
}
