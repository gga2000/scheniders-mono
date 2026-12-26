import type { useLanguage } from "@/hooks/use-language";

/** What a new order says of itself while it arrives. */
export interface NewOrder {
    id: string | null;
    name: string;
    city: string | null;
    total: number;
    photo: string | null;
    /** The page that opens it. */
    href: string;
}

export interface Teller {
    t: ReturnType<typeof useLanguage>["t"];
    dir: "rtl" | "ltr";
    open: (href: string) => void;
    /** They have been shown, and went into the Orders button of the menu. */
    landed: (orders: number) => void;
}
