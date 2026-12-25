/** Right-to-left isolate: chart labels are plain SVG text, so the mark has to travel in the string. */
const RTL_ISOLATE = "\u2067";
const POP_ISOLATE = "\u2069";

/** The numbers and dates along a chart, readable on both themes. */
export const AXIS_TICK = { fontSize: 11, fill: "var(--foreground-muted)" };

/** A date under a chart. In Arabic the day stays on its own side of the month: «24 كانون الأول», not flipped. */
export function axisDate(date: Date, locale: string, parts: Intl.DateTimeFormatOptions): string {
    const text = date.toLocaleDateString(locale, { ...parts, timeZone: "UTC" });
    return locale.startsWith("ar") ? `${RTL_ISOLATE}${text}${POP_ISOLATE}` : text;
}
