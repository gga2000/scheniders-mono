import type { HillTone } from "@scheniders/ui/hill-chart";

/** How a shop stands. Red is only for money past its day or over the limit. */
export type Standing = "late" | "owes" | "clean";

export function standingOf(shop: { balance: number; late: number; debt_limit: number }): Standing {
    if (shop.balance <= 0) return "clean";
    return shop.late > 0 || shop.balance > shop.debt_limit ? "late" : "owes";
}

/** The sky behind a shop's hill: red, sand or green. */
export const SKY_OF: Record<Standing, HillTone> = { late: "red", owes: "sand", clean: "green" };
