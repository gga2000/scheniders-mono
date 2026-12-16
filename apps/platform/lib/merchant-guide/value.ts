// =====================================================================
// Merchant guide: what Fermi gives back, in the merchant's own numbers
// =====================================================================
// The welcome opens with two days side by side: the day a merchant runs
// from a notebook and the courier's app, and the same day on Fermi. The
// minutes are Ali's, from how Iraqi merchants work today (16 Dec):
//
//   log      write the order down and copy its details            3 min
//   courier  type it again into the delivery company's app        3 min
//   receipt  print or write the receipt (3 to 5)                  4 min
//   track    find the order again to see if it was delivered      4 min
//   money    check the day's money by hand (45 min to 2 hours)   45 min a day
//
// Chatting with each customer (5 to 20 minutes) is left out on purpose:
// a chat order still needs the chat, so the claim stays one nobody can
// call inflated. Calling to confirm is not counted either, since
// merchants rarely do it.
// =====================================================================

export const ORDERS_BANDS = ["starting", "1_10", "10_30", "30_plus"] as const;
export type OrdersBand = (typeof ORDERS_BANDS)[number];

/** The orders a day each answer is counted as. A merchant who is only starting sees a small, reachable day. */
export const BAND_ORDERS: Record<OrdersBand, number> = { starting: 5, "1_10": 5, "10_30": 20, "30_plus": 40 };

export const OLD_STEP_IDS = ["chat", "log", "courier", "receipt", "track", "money", "where"] as const;
export type OldStepId = (typeof OLD_STEP_IDS)[number];

/** Minutes per order the old way, for the steps that are counted. */
export const OLD_MINUTES_PER_ORDER = { log: 3, courier: 3, receipt: 4, track: 4 } as const;
export const OLD_MONEY_MINUTES_PER_DAY = 45;
/** What an order still takes on Fermi: a look, a click to ship, a click to print. */
export const FERMI_MINUTES_PER_ORDER = 1;

export const OLD_PER_ORDER = Object.values(OLD_MINUTES_PER_ORDER).reduce((sum, m) => sum + m, 0);

export interface DaySaving {
    orders: number;
    oldMinutes: number;
    fermiMinutes: number;
    savedMinutes: number;
    /** Whole hours given back each day, rounded down so the promise is never over. */
    savedHoursPerDay: number;
    /** Hours a month, rounded down to the nearest ten. */
    savedHoursPerMonth: number;
}

export function daySaving(orders: number): DaySaving {
    const oldMinutes = orders * OLD_PER_ORDER + OLD_MONEY_MINUTES_PER_DAY;
    const fermiMinutes = orders * FERMI_MINUTES_PER_ORDER;
    const savedMinutes = oldMinutes - fermiMinutes;
    return {
        orders,
        oldMinutes,
        fermiMinutes,
        savedMinutes,
        savedHoursPerDay: Math.floor(savedMinutes / 60),
        savedHoursPerMonth: Math.floor((savedMinutes * 30) / 60 / 10) * 10,
    };
}

export function bandSaving(band: OrdersBand): DaySaving {
    return daySaving(BAND_ORDERS[band]);
}

/** Minutes Fermi has given back for the orders it has handled so far (the money check is a daily cost, so it is left out here). */
export function ordersSavedMinutes(orders: number): number {
    return Math.max(0, orders) * (OLD_PER_ORDER - FERMI_MINUTES_PER_ORDER);
}

/** 135 minutes as 2 hours and 15 minutes. */
export function hoursAndMinutes(minutes: number): { hours: number; minutes: number } {
    return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}
