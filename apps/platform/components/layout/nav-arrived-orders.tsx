"use client";

import { useLanguage } from "@/hooks/use-language";
import { useArrivedOrders } from "@/store/use-arrived-orders";
import { NavCount } from "./nav-count";

/** On the menu's Orders button: how many came in since the page was last open. */
export function NavArrivedOrders({ collapsed }: { collapsed: boolean }) {
    const { t } = useLanguage();
    const count = useArrivedOrders((state) => state.count);
    return <NavCount count={count} words={t("orders.arrival.count", { count })} collapsed={collapsed} testId="nav-arrived-orders" />;
}
