import type { FormatDistanceToken, Locale } from "date-fns";
import { ar } from "date-fns/locale";

/** Month names as Iraqis say them, January first («كانون الثاني» … «كانون الأول»). */
export const IRAQI_MONTHS = [
    "كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران",
    "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول",
] as const;

type Unit = readonly [one: string, two: string, few: string, many: string];
const SECOND: Unit = ["ثانية", "ثانيتين", "ثواني", "ثانية"];
const MINUTE: Unit = ["دقيقة", "دقيقتين", "دقائق", "دقيقة"];
const HOUR: Unit = ["ساعة", "ساعتين", "ساعات", "ساعة"];
const DAY: Unit = ["يوم", "يومين", "أيام", "يوم"];
const WEEK: Unit = ["أسبوع", "أسبوعين", "أسابيع", "أسبوع"];
const MONTH: Unit = ["شهر", "شهرين", "أشهر", "شهر"];
const YEAR: Unit = ["سنة", "سنتين", "سنوات", "سنة"];

/** "دقيقة", "دقيقتين", "5 دقائق", "12 دقيقة": no «واحدة», the dual with ين, no tanween after 10. */
function counted(n: number, [one, two, few, many]: Unit): string {
    if (n === 1) return one;
    if (n === 2) return two;
    return n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
}

/** Under a minute in the past reads «هسه», as «انحذف هسه», not «منذ أقل من دقيقة». */
const JUST_NOW: ReadonlySet<FormatDistanceToken> = new Set(["lessThanXSeconds", "xSeconds", "halfAMinute"]);

const DISTANCE: Record<FormatDistanceToken, (n: number) => string> = {
    lessThanXSeconds: (n) => `أقل من ${counted(n, SECOND)}`,
    xSeconds: (n) => counted(n, SECOND),
    halfAMinute: () => "نص دقيقة",
    lessThanXMinutes: (n) => `أقل من ${counted(n, MINUTE)}`,
    xMinutes: (n) => counted(n, MINUTE),
    aboutXHours: (n) => `${counted(n, HOUR)} تقريباً`,
    xHours: (n) => counted(n, HOUR),
    xDays: (n) => counted(n, DAY),
    aboutXWeeks: (n) => `${counted(n, WEEK)} تقريباً`,
    xWeeks: (n) => counted(n, WEEK),
    aboutXMonths: (n) => `${counted(n, MONTH)} تقريباً`,
    xMonths: (n) => counted(n, MONTH),
    aboutXYears: (n) => `${counted(n, YEAR)} تقريباً`,
    xYears: (n) => counted(n, YEAR),
    overXYears: (n) => `أكثر من ${counted(n, YEAR)}`,
    almostXYears: (n) => `${counted(n, YEAR)} تقريباً`,
};

/**
 * date-fns Arabic with Iraqi month names. date-fns ships no ar-IQ locale, and
 * its `ar` names months the Egyptian way («نوفمبر»), while the rest of the app
 * (Intl "ar-IQ", invoices, reports) says «تشرين الثاني». Every width gets the
 * full name: the Iraqi months have no short form.
 */
export const arIQ: Locale = {
    ...ar,
    code: "ar-IQ",
    localize: {
        ...ar.localize,
        month: (month) => IRAQI_MONTHS[month],
    },
    // date-fns `ar` says «منذ دقيقة واحدة» / «خلال يومان»; the app says «قبل دقيقة» / «بعد يومين».
    formatDistance: (token, count, options) => {
        const past = !options?.comparison || options.comparison < 0;
        if (options?.addSuffix && past && (JUST_NOW.has(token) || (token === "lessThanXMinutes" && count === 1))) return "هسه";
        const text = DISTANCE[token](count);
        if (!options?.addSuffix) return text;
        return past ? `قبل ${text}` : `بعد ${text}`;
    },
};
