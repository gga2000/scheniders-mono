"use client";

import { useTenant } from "@/hooks/use-tenant";
import type { CreateOrderModel } from "./use-create-order-model";

/**
 * Fills a fake customer, for the operator's own house store only (board O2):
 * null for any other shop. The order it makes is marked a test.
 */
export function useTestFill(m: CreateOrderModel): (() => void) | null {
    const { setOrderType, setFormData } = m;
    const { data: tenant } = useTenant();
    if (tenant?.plan !== "internal") return null;

    return () => {
        setOrderType("delivery");
        setFormData(prev => ({
            ...prev,
            customer_name: "علي-تيست",
            phone: "07801234567",
            secondary_phone: "07811262261",
            city: "واسط",
            address_details: "العزيزية - الجمعية",
            source: "tiktok",
            is_test: true,
            items: prev.items.length > 0 ? prev.items : [{ name: "Test Product", price: 15000, quantity: 1 }],
        }));
    };
}

/** «Test», in the header of the computer's window. */
export function CreateOrderTestFill({ m }: { m: CreateOrderModel }) {
    const { t } = m;
    const fill = useTestFill(m);
    if (!fill) return null;

    return (
        <button
            type="button"
            onClick={fill}
            className="flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-medium text-purple-700 opacity-50 shadow-sm transition-all hover:bg-purple-100 hover:opacity-100"
            title={t("orders.create.fillTestTip")}
        >
            Test
        </button>
    );
}
