import { daysAgo } from "@/lib/wholesale/days";
import type { Asked } from "@/lib/wholesale/need";
import { dayAheadText, type T } from "@/lib/wholesale/words";

/** Why this shop: «وعدك الخميس», «موعده فات من 9 أيام», and how it pays. */
export function whyText(t: T, language: "ar" | "en", today: string, asked: Asked): string {
    const day = dayAheadText(t, language, today, asked.day);
    const due = asked.why === "late" ? t("wholesale.ask.late", { count: daysAgo(today, asked.day) })
        : t(asked.why === "promise" ? "wholesale.need.promised" : asked.why === "step" ? "wholesale.need.step" : "wholesale.need.due", { day });
    const pays = !asked.paid ? t("wholesale.need.neverPaid") : asked.trust === 1 || asked.trust === 0 ? asked.gap ? t("wholesale.need.paysEvery", { days: t("wholesale.n.days", { count: Math.max(1, asked.gap) }) }) : "" : asked.trust === 2 ? t("wholesale.need.slow") : "";
    return [due, pays].filter(Boolean).join(t("wholesale.comma"));
}
