import { Gift, Store, Truck, type LucideIcon } from "lucide-react";
import type { OrderType } from "@/components/orders/create-order/use-create-order-model";

/** The kinds of order the form can make, in the order they are offered, each with the word on its button and what it means. */
export const ORDER_TYPES: Record<OrderType, { icon: LucideIcon; labelKey: string; hintKey: string }> = {
    delivery: { icon: Truck, labelKey: "orders.create.typeDelivery", hintKey: "phone.newOrder.typeHint.delivery" },
    shop: { icon: Store, labelKey: "orders.create.typeShop", hintKey: "phone.newOrder.typeHint.shop" },
    take: { icon: Gift, labelKey: "orders.create.typeTake", hintKey: "phone.newOrder.typeHint.take" },
};
