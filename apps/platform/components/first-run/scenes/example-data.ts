/**
 * The people, places and products in the moving examples. They are drawn
 * on the page and are never records: no query, count or export can meet
 * them. Names come from `ex.person.N`, `ex.city.N`, `ex.area.N`,
 * `ex.product.N`.
 */
import { ShoppingBag, SprayCan, Watch, type LucideIcon } from "lucide-react";

export type ExampleStatus = "new" | "confirmed" | "courier" | "delivered";

export const STATUS_TONE: Record<ExampleStatus, { edge: string; chip: string }> = {
    new: { edge: "bg-neutral-900", chip: "bg-neutral-100 text-neutral-800" },
    confirmed: { edge: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700" },
    courier: { edge: "bg-blue-500", chip: "bg-blue-50 text-blue-700" },
    delivered: { edge: "bg-teal-500", chip: "bg-teal-50 text-teal-700" },
};

/** Soft tiles that stand in for product photos and faces. */
export const TILES = [
    "bg-gradient-to-br from-orange-200 to-orange-500",
    "bg-gradient-to-br from-emerald-200 to-emerald-600",
    "bg-gradient-to-br from-blue-200 to-blue-600",
    "bg-gradient-to-br from-purple-200 to-purple-600",
    "bg-gradient-to-br from-amber-200 to-amber-500",
    "bg-gradient-to-br from-rose-200 to-rose-500",
] as const;

export interface ExampleOrder {
    id: string;
    /** 1 to 6: which person, city and tile. */
    n: 1 | 2 | 3 | 4 | 5 | 6;
    product: 1 | 2 | 3;
    price: number;
    status: ExampleStatus;
}

export const EXAMPLE_ORDERS: readonly ExampleOrder[] = [
    { id: "#1045", n: 1, product: 1, price: 35000, status: "new" },
    { id: "#1044", n: 2, product: 2, price: 29750, status: "confirmed" },
    { id: "#1043", n: 3, product: 3, price: 42000, status: "courier" },
    { id: "#1042", n: 4, product: 1, price: 35000, status: "courier" },
    { id: "#1041", n: 5, product: 2, price: 29750, status: "delivered" },
    { id: "#1040", n: 6, product: 3, price: 42000, status: "delivered" },
];

/** The picture on each example product's tile. */
export const PRODUCT_ICONS: Record<1 | 2 | 3, LucideIcon> = { 1: ShoppingBag, 2: SprayCan, 3: Watch };

export const EXAMPLE_PRICES: Record<1 | 2 | 3, number> = { 1: 35000, 2: 29750, 3: 42000 };
