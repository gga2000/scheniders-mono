"use client";

import { Ban, CalendarClock, FilePen, History, Link2, Store, TriangleAlert } from "lucide-react";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { useDraftNote } from "@/components/orders/create-order/use-draft-note";
import { PhoneNote } from "@/components/mobile/shell/phone-note";
import { formatScheduledDate } from "@/lib/order-format-utils";

const DRAFT_ICONS = { basket: Link2, device: History, saved: FilePen } as const;

/** What is worth knowing before the order is typed: where its fields came from, what the plan still allows, when it leaves. Nothing at all on a plain new order. */
export function NewOrderNotices({ m }: { m: CreateOrderModel }) {
    const { t, language, limitBlocked, limitWarning, postponeTo, orderType } = m;
    const draft = useDraftNote(m);
    if (!draft && !limitBlocked && !limitWarning && !postponeTo && orderType === "delivery") return null;
    return (
        <div className="space-y-2 px-3 pt-3">
            {draft && (
                <PhoneNote
                    icon={DRAFT_ICONS[draft.from]}
                    title={draft.label}
                    text={(draft.who || draft.when) && <bdi>{[draft.who, draft.when].filter(Boolean).join(" · ")}</bdi>}
                    action={{ label: draft.action, onClick: draft.onAction }}
                    data-testid="phone-order-draft-note"
                />
            )}
            {limitBlocked ? <PhoneNote icon={Ban} tone="danger" title={t("orders.create.blocked")} text={limitBlocked} />
                : limitWarning && <PhoneNote icon={TriangleAlert} tone="warn" title={limitWarning} />}
            {/* A future date postpones the order; the day it was placed stays today. */}
            {postponeTo && <PhoneNote icon={CalendarClock} tone="info" title={t("orders.create.scheduledNote", { date: formatScheduledDate(postponeTo, language) })} />}
            {orderType === "shop" && <PhoneNote icon={Store} title={t("orders.create.shopNote")} />}
        </div>
    );
}
