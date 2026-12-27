"use client";

import type { ComponentProps } from "react";
import { LazyPart } from "@/components/layout/lazy-part";
import type { OrderDetailsModal } from "@/components/orders/order-details-modal";
import type { WhatsAppTemplatePanel } from "@/components/orders/whatsapp-template-panel";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";

const loadOpenOrder = () => import("@/components/orders/order-details-modal").then((m) => m.OrderDetailsModal);
const loadTemplates = () => import("@/components/orders/whatsapp-template-panel").then((m) => m.WhatsAppTemplatePanel);

/** Fetches the windows of the phone's orders page once its orders are there, so the first tap finds them. */
export function useOrdersWindows(): void {
    useWarmWhenQuiet(loadOpenOrder);
    useWarmWhenQuiet(loadTemplates);
}

/** The open order; its code is not part of the page's first download. */
export function OpenOrderWindow(props: ComponentProps<typeof OrderDetailsModal>) {
    return <LazyPart load={loadOpenOrder} when props={props} onFail={props.onClose} />;
}

/** The ready messages of one order. */
export function TemplatesWindow(props: ComponentProps<typeof WhatsAppTemplatePanel>) {
    return <LazyPart load={loadTemplates} when={props.open} props={props} onFail={props.onClose} />;
}
