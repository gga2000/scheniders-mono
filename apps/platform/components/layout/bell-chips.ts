import type { NotificationFacets } from "@/hooks/use-notification-center";
import type { NotificationKind } from "@/lib/notification-kinds";

/** The bell's buttons, in this order. «الفلوس» only for people who may see money. */
export type BellChip = "all" | NotificationKind;
export const BELL_CHIPS: readonly BellChip[] = ["all", "attention", "new_orders", "changes", "delivery", "team", "money"];

export const isBellChip = (v: string | null): v is BellChip => v !== null && (BELL_CHIPS as readonly string[]).includes(v);

interface BellTabsInput {
    picked: BellChip;
    facets: NotificationFacets | undefined;
    /** How many things need someone now. */
    needs: number;
    /** The reader may see money. */
    seesMoney: boolean;
}

/** The buttons to show and the number on each: what needs someone, and what is unread of the kinds the bell's own number counts. */
export function bellTabs({ picked, facets, needs, seesMoney }: BellTabsInput): { id: BellChip; count: number }[] {
    const unread = (kind: NotificationKind) => facets?.kinds[kind].unread ?? 0;
    return BELL_CHIPS
        .filter((id) => id !== "money" || picked === "money" || (seesMoney && (facets?.kinds.money.total ?? 0) > 0))
        .map((id) => ({ id, count: id === "attention" ? needs : id === "new_orders" || id === "team" ? unread(id) : 0 }));
}
