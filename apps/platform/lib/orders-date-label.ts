/**
 * The label on the orders toolbar's date button: a quick pick's name when the
 * range is one («اليوم», «آخر 7 أيام»…), else the days as numbers («23/11 –
 * 29/11»; English keeps "Oct 3 — Oct 5").
 *
 * The picks and their ranges are the picker's own (lib/orders/date-presets),
 * on the same Baghdad day and week start, so the button names exactly what the
 * picker lit. The pick the merchant chose wins when two share a range. Two older
 * ranges are still recognised: "last 7" and "last 30" saved from a day further
 * back, before the picker counted today in.
 */
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { formatDayNumbers, presetFor, weekStartFor } from "@/lib/orders/date-presets";

type Translate = (key: string) => string;

export function ordersDateLabel(
    dateFrom: string | null | undefined,
    dateTo: string | null | undefined,
    preset: string | null | undefined,
    t: Translate,
    language: "ar" | "en",
    now: Date = new Date(),
): string {
    if (!dateFrom) return t("orders.dateLabel.all");
    const to = dateTo || dateFrom;
    const today = baghdadDayKey(now);

    const named = presetFor([dateFrom, to], today, weekStartFor(language), preset);
    if (named) return t(`orders.dateLabel.${named}`);
    if (to === today && dateFrom === addDaysToDayKey(today, -7)) return t("orders.dateLabel.last7");
    if (to === today && dateFrom === addDaysToDayKey(today, -30)) return t("orders.dateLabel.last30");

    if (language === "ar") return formatDayNumbers([dateFrom, to], today);
    const show = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return dateFrom === to ? show(dateFrom) : `${show(dateFrom)} — ${show(to)}`;
}

/** Picker presets a dashboard link may name (lib/orders/date-presets ids). */
const DRILL_PRESETS: ReadonlySet<string> = new Set(["today", "last7", "last30"]);
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export interface DrillDays {
    from: string | undefined;
    to: string | undefined;
    preset: string | null;
}

/**
 * The days a dashboard link asks Orders to show (ordersDrillQuery): `from`/`to`
 * Baghdad day keys with the picker preset that names them, or `dates=all` for
 * every day. Null when the link names no days, so Orders keeps its own.
 */
export function drillDays(params: URLSearchParams): DrillDays | null {
    if (params.get("dates") === "all") return { from: undefined, to: undefined, preset: null };
    const from = params.get("from");
    const to = params.get("to");
    if (!from || !to || !DAY_KEY.test(from) || !DAY_KEY.test(to) || from > to) return null;
    const preset = params.get("preset");
    return { from, to, preset: preset && DRILL_PRESETS.has(preset) ? preset : null };
}
