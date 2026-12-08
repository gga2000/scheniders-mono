/**
 * The New order window writes the order's date as `yyyy/mm/dd hh:mm`
 * (24-hour, local time), and reads it back from what was typed.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** `2026/12/08 09:40` for a date, in the browser's own time. */
export function formatOrderStamp(at: Date): string {
    if (Number.isNaN(at.getTime())) return "";
    return `${at.getFullYear()}/${pad(at.getMonth() + 1)}/${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

const STAMP = /^\s*(\d{4})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s+(\d{1,2})\s*:\s*(\d{2})\s*$/;

/**
 * The date a typed stamp names, or null when it is not a whole, real one
 * (`2026/02/30` is refused, not rolled into March). Arabic-Indic digits count.
 */
export function parseOrderStamp(text: string): Date | null {
    const western = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
    const m = STAMP.exec(western);
    if (!m) return null;
    const [year, month, day, hour, minute] = m.slice(1).map(Number);
    if (month < 1 || month > 12 || hour > 23 || minute > 59) return null;
    const at = new Date(year, month - 1, day, hour, minute);
    if (at.getFullYear() !== year || at.getMonth() !== month - 1 || at.getDate() !== day) return null;
    return at;
}
