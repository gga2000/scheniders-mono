// Column definitions for resizable columns
export const DEFAULT_COLUMN_WIDTHS: Record<string, number> = {
    rowNum: 48, checkbox: 40, orderId: 100, customer: 180, phone: 140, phone2: 140,
    city: 100, address: 170, products: 190, amount: 100, source: 72, date: 100, status: 140,
};

// The status is last: it stays pinned to the table's right edge while the others slide under it.
export const COLUMN_KEYS = ['rowNum', 'checkbox', 'orderId', 'customer', 'phone', 'phone2', 'city', 'address', 'products', 'amount', 'source', 'date', 'status'] as const;
export const PINNED_STATUS = "sticky right-0 z-10 shadow-[-12px_0_14px_-12px_rgba(15,23,42,0.28)] dark:shadow-[-14px_0_16px_-10px_rgba(0,0,0,0.75)]";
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
