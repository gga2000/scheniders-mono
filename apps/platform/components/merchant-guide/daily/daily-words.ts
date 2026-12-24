import type { DailyStep } from "@/lib/merchant-guide/daily";

type Translate = (key: string) => string;

/** A step's title without the marks that light words in gold (KineticTitle). */
export function dailyStepName(t: Translate, step: DailyStep): string {
    return t(`guide.day.${step}.title`).replaceAll("*", "");
}
