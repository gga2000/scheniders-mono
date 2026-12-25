import type { DailyStep } from "@/lib/merchant-guide/daily";

/** Each step's own scene (public/onboarding), dark on the left where the words stand and lit by its last frame. */
export const DAILY_FILM: Record<DailyStep, string> = {
    open: "day-open",
    order: "day-order",
    products: "day-products",
    delivery: "day-delivery",
    share: "day-share",
    ring: "day-ring",
    look: "day-look",
};

type Translate = (key: string) => string;

/** A step's title without the marks that light words in gold (KineticTitle). */
export function dailyStepName(t: Translate, step: DailyStep): string {
    return t(`guide.day.${step}.title`).replaceAll("*", "");
}
