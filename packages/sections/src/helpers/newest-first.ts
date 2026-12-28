import type { Product } from "../types";

/** The order of a product list that asks for no other: newest first. Products without a date keep theirs, after the rest. */
export const newestFirst = (a: Product, b: Product): number => (b.created_at ?? "").localeCompare(a.created_at ?? "");
