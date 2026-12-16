"use client";

import { LiveExample } from "./live-example";
import { ExampleCustomers } from "./scenes/example-customers";
import { ExampleMoney } from "./scenes/example-money";
import { ExampleOrders } from "./scenes/example-orders";
import { ExampleProducts } from "./scenes/example-products";

/** Orders, before the first order. */
export function OrdersFirstRunPreview({ onNewOrder }: { onNewOrder: () => void }) {
    return (
        <LiveExample prefix="orders.firstRun" film="orders" testId="orders-first-run-preview" action={{ kind: "click", onClick: onNewOrder }}>
            <ExampleOrders />
        </LiveExample>
    );
}

/** Customers, before the first customer: they come from orders, so the step is on Orders. */
export function CustomersFirstRunPreview() {
    return (
        <LiveExample prefix="customers.firstRun" film="customers" testId="customers-first-run-preview" action={{ kind: "link", href: "/orders" }}>
            <ExampleCustomers />
        </LiveExample>
    );
}

/** Products, before the first product. Members who may not add products see it without the button. */
export function ProductsFirstRunPreview({ onAddProduct }: { onAddProduct?: () => void }) {
    return (
        <LiveExample prefix="products.firstRun" film="products" testId="products-first-run-preview" action={onAddProduct ? { kind: "click", onClick: onAddProduct } : undefined} fade={false}>
            <ExampleProducts />
        </LiveExample>
    );
}

/** Finances, before the first order: the numbers come from orders, so the step is on Orders. */
export function FinancesFirstRunPreview() {
    return (
        <LiveExample prefix="fin.firstRun" film="finances" testId="finances-first-run-preview" action={{ kind: "link", href: "/orders" }}>
            <ExampleMoney />
        </LiveExample>
    );
}
