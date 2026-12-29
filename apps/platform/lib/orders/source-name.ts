import type { OrderSource } from "@/types/order";

/**
 * Where one order came from, by name. On an order «meta» is a customer who
 * wrote on Instagram or Facebook, so it carries the names of the two apps, the
 * same words the person typing the order picked. In Reports and Finances the
 * same source is the ads the shop pays for and keeps their name
 * (reports.source.name.meta).
 */
export function orderSourceName(source: OrderSource, t: (key: string, fallback?: string) => string): string {
    return source === "meta" ? t("orders.source.meta") : t(`reports.source.name.${source}`, source);
}
