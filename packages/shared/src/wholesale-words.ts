import { clockOf, weekdayOf, type PartOfDay } from "./wholesale";

/** Wholesale words that stand on both sides: the merchant sees on his screen exactly what the shop reads on its own page. */

interface BothSides {
    /** On the shutter, while the merchant changes his prices. */
    shut: string;
    /** When he is back; null once the time he gave has passed. */
    back: (until: string | null, today: string) => string;
    /** A day of the week, 0 = Sunday. */
    weekday: (day: number) => string;
    /** The day of the week a debt comes down on. */
    every: (day: string) => string;
}

const WEEKDAYS_AR = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"] as const;
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const PART_AR: Record<PartOfDay, string> = { morning: "الصبح", noon: "الظهر", afternoon: "العصر", night: "بالليل" };

export const WHOLESALE_WORDS: Record<"ar" | "en", BothSides> = {
    ar: {
        shut: "دنعدّل الأسعار",
        back: (until, today) => {
            if (until === null) return "راجعين بعد شوية";
            const { day, time, part } = clockOf(until);
            return ["نرجعلك", day > today ? "باجر" : "", time, PART_AR[part]].filter(Boolean).join(" ");
        },
        weekday: (day) => WEEKDAYS_AR[day],
        every: (day) => `كل ${WEEKDAYS_AR[weekdayOf(day)]}`,
    },
    en: {
        shut: "Changing our prices",
        back: (until, today) => {
            if (until === null) return "Back in a little while";
            const { day, time, half } = clockOf(until);
            return `Back ${day > today ? "tomorrow " : ""}at ${time} ${half}`;
        },
        weekday: (day) => WEEKDAYS_EN[day],
        every: (day) => `every ${WEEKDAYS_EN[weekdayOf(day)]}`,
    },
};
