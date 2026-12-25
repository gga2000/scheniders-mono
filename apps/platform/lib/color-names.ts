/** The everyday colour names a shop types, with the dot each one gets. */
const COLORS: Record<string, string> = {
    "احمر": "#dc2626", "ازرق": "#2563eb", "اخضر": "#16a34a", "اصفر": "#facc15", "اسود": "#111111", "ابيض": "#ffffff",
    "رمادي": "#9ca3af", "رصاصي": "#9ca3af", "بني": "#7c4a21", "جوزي": "#7c4a21", "بيج": "#e8d9c0", "كريمي": "#f5ecd7",
    "وردي": "#f472b6", "بنفسجي": "#7c3aed", "برتقالي": "#f97316", "كحلي": "#1e2a4a", "نيلي": "#1e2a4a", "سمائي": "#7dd3fc",
    "ماروني": "#7f1d1d", "زيتوني": "#6b7031", "ذهبي": "#d4af37", "فضي": "#c0c0c0",
    red: "#dc2626", blue: "#2563eb", green: "#16a34a", yellow: "#facc15", black: "#111111", white: "#ffffff", gray: "#9ca3af",
    grey: "#9ca3af", brown: "#7c4a21", beige: "#e8d9c0", pink: "#f472b6", purple: "#7c3aed", orange: "#f97316", navy: "#1e2a4a",
};

/** The dot of a colour typed by name, or null for a name this list does not know. */
export function colorHex(name: string): string | null {
    return COLORS[name.trim().toLowerCase().replace(/[أإآ]/g, "ا")] ?? null;
}
