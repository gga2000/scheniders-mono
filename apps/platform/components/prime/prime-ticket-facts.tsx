"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardData } from "@/hooks/use-prime-board";
import { primeWhen } from "@/lib/prime/when";
import { formatCount } from "@/lib/utils";
import { PrimeReasonTag } from "./prime-reason-tag";

/** The parcel a ticket is about, above its chat (idea n4): where it is, since when, why, and its cash. Nothing for a parcel that left the board. */
export function PrimeTicketFacts({ orderId, data }: { orderId: string; data: PrimeBoardData | null }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const view = data?.views.get(orderId);
    const order = data?.orders.get(orderId);
    if (!data || !view || !order) return null;
    const facts = [
        { key: "place", label: t("prime.facts.place"), value: view.stepName ?? "—" },
        { key: "since", label: t("prime.facts.since"), value: primeWhen(view.statusChangedAt ?? view.sentAt, t, language) },
        { key: "cash", label: t("prime.facts.cash"), value: `${formatCount(data.cash.get(orderId) ?? 0)} ${t("common.iqd")}` },
        { key: "city", label: t("prime.facts.city"), value: order.city ?? "—" },
    ];
    return (
        <div data-prime-ticket-facts className="flex flex-wrap items-center gap-x-7 gap-y-3 rounded-2xl bg-[#F7F5F1] px-4 py-3 dark:bg-white/[0.05]">
            {facts.map((f) => (
                <p key={f.key} className="min-w-0 text-left">
                    <span className="block text-[11px] text-muted">{f.label}</span>
                    <b dir={dir} className="block truncate text-left text-[13px] font-semibold text-foreground">
                        {f.value}
                    </b>
                </p>
            ))}
            <PrimeReasonTag view={view} />
        </div>
    );
}
