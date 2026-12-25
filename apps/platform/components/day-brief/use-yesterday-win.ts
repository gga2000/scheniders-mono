"use client";

import { useLanguage } from "@/hooks/use-language";
import { useShopDay } from "@/hooks/use-shop-day";
import { useShopRecords } from "@/hooks/use-shop-records";
import { hourWords } from "@/lib/goals/hour-words";
import { yesterdayWin } from "@/lib/goals/records";

/** What yesterday beat, in a few words; null on most mornings. */
export function useYesterdayWin(): string | null {
    const { t } = useLanguage();
    const { data: day } = useShopDay();
    const { data: records } = useShopRecords();
    const win = records && day ? yesterdayWin(records, day.day) : null;
    if (!win) return null;
    return win.kind === "hour" ? t("dayBrief.win.hour", { count: win.orders, hour: hourWords(t, win.hour) }) : t(`dayBrief.win.${win.kind}`);
}
