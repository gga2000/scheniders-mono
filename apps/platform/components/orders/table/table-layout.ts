// Column definitions for resizable columns
export const DEFAULT_COLUMN_WIDTHS: Record<string, number> = {
    rowNum: 48, checkbox: 40, orderId: 100, customer: 180, phone: 140, phone2: 140,
    city: 100, address: 170, products: 190, amount: 100, source: 72, date: 100, status: 140,
};

// The status is last: it stays pinned to the table's right edge while the others slide under it.
export const COLUMN_KEYS = ['rowNum', 'checkbox', 'orderId', 'customer', 'phone', 'phone2', 'city', 'address', 'products', 'amount', 'source', 'date', 'status'] as const;
// Its soft edge is a strip as tall as the row, so it reads as one line down the table. It shows only
// while columns are hidden under it (the table then carries `data-columns-under`).
export const PINNED_STATUS = "sticky right-0 z-10 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-4 before:bg-linear-to-l before:from-slate-900/10 before:to-transparent before:opacity-0 before:transition-opacity group-data-[columns-under]/table:before:opacity-100 dark:before:from-black/50";
// Text that is often cut short. On a wide screen these share the spare room, so the table always
// reaches the page's right edge and the status with it.
export const GROWING_COLUMNS: ReadonlySet<string> = new Set(['address', 'products']);
export const gridTemplateOf = (widths: Record<string, number>): string =>
    COLUMN_KEYS.map((key) => {
        const width = widths[key] || DEFAULT_COLUMN_WIDTHS[key];
        // Its share is its own width: with no room to spare it then measures exactly that.
        return GROWING_COLUMNS.has(key) ? `minmax(${width}px, ${width}fr)` : `${width}px`;
    }).join(' ');
export const RESIZABLE_COLUMNS = new Set(['customer', 'phone', 'phone2', 'city', 'address', 'products', 'amount', 'status', 'date']);

export const loadColumnWidths = (): Record<string, number> => {
    if (typeof window === 'undefined') return { ...DEFAULT_COLUMN_WIDTHS };
    try {
        const stored = localStorage.getItem('table-column-widths');
        if (stored) return { ...DEFAULT_COLUMN_WIDTHS, ...JSON.parse(stored) };
    } catch {}
    return { ...DEFAULT_COLUMN_WIDTHS };
};

// Avatar color palette for customer initials
export const AVATAR_COLORS = [
    { bg: "bg-blue-100", text: "text-blue-700" },
    { bg: "bg-emerald-100", text: "text-emerald-700" },
    { bg: "bg-amber-100", text: "text-amber-700" },
    { bg: "bg-purple-100", text: "text-purple-700" },
    { bg: "bg-rose-100", text: "text-rose-700" },
    { bg: "bg-cyan-100", text: "text-cyan-700" },
];

export const getAvatarColor = (name: string) => {
    const code = name ? name.charCodeAt(0) + (name.charCodeAt(name.length - 1) || 0) : 0;
    return AVATAR_COLORS[code % AVATAR_COLORS.length];
};

export const getInitials = (name: string) => {
    if (!name) return "?";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0);
    return parts[0].charAt(0) + parts[parts.length - 1].charAt(0);
};

// Format date without year: M-DD
export const formatDateShort = (dateStr: string) => {
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}-${d.getDate().toString().padStart(2, '0')}`;
};


// Density config
export const DENSITY_CONFIG = {
    compact: { rowHeight: 52, cellPy: "py-1.5", fontSize: "text-[10px]", avatarSize: "w-6 h-6 text-[9px]" },
    comfortable: { rowHeight: 72, cellPy: "py-2.5", fontSize: "text-xs", avatarSize: "w-7 h-7 text-[10px]" },
    spacious: { rowHeight: 88, cellPy: "py-3.5", fontSize: "text-xs", avatarSize: "w-8 h-8 text-[11px]" },
} as const;
