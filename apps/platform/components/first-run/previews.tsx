"use client";

import { AlertTriangle, BarChart3, CheckCircle2, Crown, Eye, MessageCircle, PackageCheck, Printer, Repeat, ShieldAlert, Truck, Wallet } from "lucide-react";
import { FirstRunPreview } from "./first-run-preview";

const GREEN = "bg-emerald-50 text-emerald-700";
const BLUE = "bg-blue-50 text-blue-700";
const TEAL = "bg-teal-50 text-teal-700";
const AMBER = "bg-amber-50 text-amber-700";
const RED = "bg-red-50 text-red-700";

/** Orders, before the first order. */
export function OrdersFirstRunPreview({ onNewOrder }: { onNewOrder: () => void }) {
    return (
        <FirstRunPreview
            prefix="orders.firstRun"
            testId="orders-first-run-preview"
            rows={[
                { id: "confirmed", tone: GREEN, icon: MessageCircle },
                { id: "courier", tone: BLUE, icon: Truck },
                { id: "delivered", tone: TEAL, icon: CheckCircle2 },
            ]}
            gains={[
                { id: "confirm", icon: MessageCircle },
                { id: "print", icon: Printer },
                { id: "money", icon: Wallet },
            ]}
            action={{ onClick: onNewOrder }}
        />
    );
}

/** Customers, before the first customer: they come from orders, so the step is on Orders. */
export function CustomersFirstRunPreview() {
    return (
        <FirstRunPreview
            prefix="customers.firstRun"
            testId="customers-first-run-preview"
            rows={[
                { id: "vip", tone: AMBER, icon: Crown },
                { id: "steady", tone: GREEN, icon: Repeat },
                { id: "risky", tone: RED, icon: ShieldAlert },
            ]}
            gains={[
                { id: "history", icon: Eye },
                { id: "risk", icon: ShieldAlert },
                { id: "vip", icon: Crown },
            ]}
            action={{ href: "/orders" }}
        />
    );
}

/** Products, before the first product. Members who may not add products see it without the button. */
export function ProductsFirstRunPreview({ onAddProduct }: { onAddProduct?: () => void }) {
    return (
        <FirstRunPreview
            prefix="products.firstRun"
            testId="products-first-run-preview"
            rows={[
                { id: "selling", tone: GREEN, icon: PackageCheck },
                { id: "low", tone: AMBER, icon: AlertTriangle },
                { id: "out", tone: RED, icon: AlertTriangle },
            ]}
            gains={[
                { id: "stock", icon: PackageCheck },
                { id: "low", icon: AlertTriangle },
                { id: "store", icon: Eye },
            ]}
            action={onAddProduct ? { onClick: onAddProduct } : undefined}
        />
    );
}

/** Finances, before the first order: the numbers below it are all zero until then. */
export function FinancesFirstRunPreview() {
    return (
        <FirstRunPreview
            prefix="fin.firstRun"
            testId="finances-first-run-preview"
            rows={[
                { id: "sales", tone: GREEN, icon: BarChart3 },
                { id: "courier", tone: BLUE, icon: Truck },
                { id: "profit", tone: TEAL, icon: Wallet },
            ]}
            gains={[
                { id: "profit", icon: Wallet },
                { id: "courier", icon: Truck },
                { id: "costs", icon: BarChart3 },
            ]}
            action={{ href: "/orders" }}
        />
    );
}
