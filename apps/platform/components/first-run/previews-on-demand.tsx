"use client";

import { LazyPart } from "@/components/layout/lazy-part";

// A page imports its preview from here. The example scenes draw the real order,
// customer and product cards, so a shop that already has its own never
// downloads them.

const loadOrders = () => import("./previews").then((m) => m.OrdersFirstRunPreview);
const loadCustomers = () => import("./previews").then((m) => m.CustomersFirstRunPreview);
const loadProducts = () => import("./previews").then((m) => m.ProductsFirstRunPreview);
const loadFinances = () => import("./previews").then((m) => m.FinancesFirstRunPreview);

const NO_PROPS = {};

export function OrdersFirstRunPreview(props: { onNewOrder: () => void }) {
    return <LazyPart load={loadOrders} when props={props} />;
}

export function CustomersFirstRunPreview() {
    return <LazyPart load={loadCustomers} when props={NO_PROPS} />;
}

export function ProductsFirstRunPreview(props: { onAddProduct?: () => void }) {
    return <LazyPart load={loadProducts} when props={props} />;
}

export function FinancesFirstRunPreview() {
    return <LazyPart load={loadFinances} when props={NO_PROPS} />;
}
