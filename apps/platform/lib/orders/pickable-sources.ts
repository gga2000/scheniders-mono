import type { OrderSource } from "@/types/order";

/** Sources a merchant picks by hand when editing an order; the order's own source is always listed too. */
export const PICKABLE_SOURCES: readonly OrderSource[] = ["whatsapp", "lightfunnels", "meta", "tiktok", "delivery_import", "shop", "other"];
