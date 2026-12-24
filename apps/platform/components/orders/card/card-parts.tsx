"use client";

import type { ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { LazyPart } from "@/components/layout/lazy-part";
import type { BlacklistDialog } from "@/components/orders/blacklist-dialog";
import type { PrimeParcelPanel } from "./prime-parcel-panel";
import type { WhatsAppStepsPanel } from "./whatsapp-steps-panel";

// What a card opens on a tap. The list itself does not wait for their code:
// it downloads once the page is quiet (orders-page-list), or on the tap.
export const loadBlacklistDialog = () => import("@/components/orders/blacklist-dialog").then((m) => m.BlacklistDialog);
export const loadPrimeParcelPanel = () => import("./prime-parcel-panel").then((m) => m.PrimeParcelPanel);
export const loadWhatsAppStepsPanel = () => import("./whatsapp-steps-panel").then((m) => m.WhatsAppStepsPanel);

const WAITING = (
    <div aria-busy="true" className="flex h-32 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
);

export function CardBlacklistDialog(props: ComponentProps<typeof BlacklistDialog>) {
    return <LazyPart load={loadBlacklistDialog} when={props.open} props={props} onFail={props.onClose} />;
}

export function CardPrimePanel({ onFail, ...props }: ComponentProps<typeof PrimeParcelPanel> & { onFail: () => void }) {
    return <LazyPart load={loadPrimeParcelPanel} when props={props} onFail={onFail} fallback={WAITING} />;
}

export function CardWhatsAppPanel(props: ComponentProps<typeof WhatsAppStepsPanel>) {
    return <LazyPart load={loadWhatsAppStepsPanel} when props={props} onFail={props.onClose} fallback={WAITING} />;
}
