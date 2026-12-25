import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HillPoint } from "@scheniders/ui/hill-chart";
import { addDaysToDayKey, toBaghdadDayKey } from "@/lib/order-window";

/** Today for one shop, as get_shop_day answers it (one small read for every page). */
export const shopDaySchema = z.object({
    /** The Baghdad day these numbers are about. */
    day: z.string(),
    /** Orders a day the shop asked of itself; null while it has no goal. */
    goal: z.number().int().positive().nullable(),
    orders: z.number().int().nonnegative(),
    /** Orders that came in during each hour of today, 0 to 23. */
    hours: z.array(z.number().int().nonnegative()).length(24),
    /** Orders of the fourteen days before today, oldest first. */
    before: z.array(z.number().int().nonnegative()).length(14),
    /** When the order that made the goal came in. */
    reached_at: z.string().nullable(),
    last_order_at: z.string().nullable(),
    /** The first order the shop ever had, while it is under two days old. */
    first_order: z
        .object({ id: z.string(), order_id: z.string(), customer: z.string(), city: z.string().nullable(), price: z.number(), at: z.string() })
        .nullable(),
});
export type ShopDay = z.infer<typeof shopDaySchema>;
export type FirstOrder = NonNullable<ShopDay["first_order"]>;

export const SHOP_DAY_KEY = "shop-day";
export const shopDayKey = (tenantId: string | null) => [SHOP_DAY_KEY, tenantId] as const;

export async function readShopDay(client: SupabaseClient, tenantId: string): Promise<ShopDay> {
    const { data, error } = await client.rpc("get_shop_day", { p_tenant_id: tenantId });
    if (error) throw error;
    return shopDaySchema.parse(data);
}

/** The shops, by comma, whose question was closed on this device. */
export const GOAL_ASK_CLOSED_KEY = "fermiGoalAskClosed";

export const MAX_DAILY_GOAL = 10_000;

export type GoalPick = "normal" | "higher" | "strong";
/** As they stand on screen. */
export const GOAL_PICK_ORDER: readonly GoalPick[] = ["normal", "higher", "strong"];

/** For a shop with too few days behind it to know what is normal. */
const FIRST_PICKS = [1, 3, 5] as const;
const DAYS_TO_KNOW = 4;

/**
 * Three goals to choose from: an ordinary day of the last two weeks, the best
 * day of them, and one in between. Days with no order at all are left out, so a
 * shop that paused its ads is not offered a goal of one.
 */
export function goalPicks(before: readonly number[]): { picks: Record<GoalPick, number>; own: boolean } {
    const days = before.filter((n) => n > 0).sort((a, b) => a - b);
    const own = days.length >= DAYS_TO_KNOW;
    if (!own) return { picks: { normal: FIRST_PICKS[0], higher: FIRST_PICKS[1], strong: FIRST_PICKS[2] }, own };
    const normal = round(days[Math.floor((days.length - 1) / 2)]);
    const strong = Math.max(round(days[days.length - 1]), normal + 2);
    const higher = Math.min(Math.max(round(normal + (strong - normal) * 0.4), normal + 1), strong - 1);
    return { picks: { normal, higher, strong }, own };
}

/** A goal is a whole number to remember: from 20 up it ends in 0 or 5. */
const round = (n: number): number => (n < 20 ? Math.round(n) : Math.round(n / 5) * 5);

/** Two whole days with no order: the goal sleeps instead of counting misses. */
export function isResting(day: ShopDay): boolean {
    const last = toBaghdadDayKey(day.last_order_at);
    return last !== null && last < addDaysToDayKey(day.day, -2);
}

/** What the top of Home shows for this day: the goal, the goal asleep, or the question that sets one, asked of managers only. */
export function goalLook(day: ShopDay, mayChange: boolean): "band" | "rest" | "ask" | null {
    if (day.goal !== null) return isResting(day) ? "rest" : "band";
    return mayChange ? "ask" : null;
}

/** Whole days since the last order, for «آخر طلب قبل 3 أيام». */
export function daysSince(day: ShopDay): number {
    const last = toBaghdadDayKey(day.last_order_at);
    return last === null ? 0 : Math.round((Date.parse(day.day) - Date.parse(last)) / 86_400_000);
}

/** The morning starts here on the curve, or at the first order if that came earlier. */
const FIRST_HOUR = 8;
const FEWEST_HOURS = 6;

/** Today so far as a hill: one point for each hour from the morning to now. */
export function dayHill(hours: readonly number[], hourNow: number, label: (hour: number) => string): { points: HillPoint[]; best: number | undefined } {
    const first = hours.findIndex((n) => n > 0);
    const from = Math.max(0, Math.min(FIRST_HOUR, first === -1 ? FIRST_HOUR : first, hourNow - FEWEST_HOURS + 1));
    // An hour with no order keeps its place on the ridge and says nothing.
    const points = hours.slice(from, hourNow + 1).map((value, i) => ({ value, label: value > 0 ? label(from + i) : "", ...(value > 0 ? {} : { text: "" }) }));
    const top = Math.max(0, ...points.map((p) => p.value));
    return { points, best: top > 0 ? points.findIndex((p) => p.value === top) : undefined };
}
