"use client";

import type { ComponentProps } from "react";
import { LazyPart } from "@/components/layout/lazy-part";
import { useOrderStore } from "@/store/use-order-store";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import type { OrderBulkDialogs } from "./order-bulk-dialogs";

const loadDialogs = () => import("./order-bulk-dialogs").then((m) => m.OrderBulkDialogs);

/** The bulk windows and the floating bar: nothing to show until orders are picked or one of them opens. */
export function OrderBulkDialogsOnDemand(props: ComponentProps<typeof OrderBulkDialogs>) {
    useWarmWhenQuiet(loadDialogs);
    const picked = useOrderStore((s) => s.selectedOrders.size > 0 || s.isExportModalOpen);
    const { deleteConfirmOpen, shipConfirmOpen, moveTransitOpen, rescheduleOpen } = props.bulk;
    return <LazyPart load={loadDialogs} when={picked || deleteConfirmOpen || shipConfirmOpen || moveTransitOpen || rescheduleOpen} props={props} />;
}
