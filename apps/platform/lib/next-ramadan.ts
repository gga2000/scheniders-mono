const DAY_MS = 86_400_000;

/** Month 9 of the Umm al-Qura calendar; the real start can move a day with the moon. */
const hijriMonth = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { month: "numeric", timeZone: "UTC" });

function isRamadan(day: number): boolean {
    return hijriMonth.format(day) === "9";
}

/**
 * The current or next Ramadan as whole days ("2027-02-08"). `end` is the day
 * after the last fasting day, so a window from start to end covers the month.
 */
export function nextRamadan(now: Date): { start: string; end: string } {
    let day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (isRamadan(day)) while (isRamadan(day - DAY_MS)) day -= DAY_MS;
    else while (!isRamadan(day)) day += DAY_MS;
    const start = day;
    while (isRamadan(day)) day += DAY_MS;
    const iso = (value: number) => new Date(value).toISOString().slice(0, 10);
    return { start: iso(start), end: iso(day) };
}
