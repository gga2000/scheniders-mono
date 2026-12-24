import type { NotificationKind } from "@/lib/notification-kinds";

/** The bell's buttons, in this order. «الفلوس» only for people who may see money. */
export type BellChip = "all" | NotificationKind;
export const BELL_CHIPS: readonly BellChip[] = ["all", "attention", "new_orders", "changes", "delivery", "team", "money"];

export const isBellChip = (v: string | null): v is BellChip => v !== null && (BELL_CHIPS as readonly string[]).includes(v);
