"use client";

import { useState } from "react";
import { PackageCheck, Phone } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatCount } from "@/lib/utils";
import { PrimePickupDialog } from "./prime-pickup-dialog";

/** «نادي مندوب برايم» (ideas n1, x3): the parcels waiting to be taken, and the store's Prime numbers with a ready message. */
export function PrimePickupCard({ waiting, admin }: { waiting: { parcels: number; cash: number }; admin: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    return (
        <section data-prime-pickup={waiting.parcels} className="flex flex-col gap-3 rounded-[22px] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
            <h2 className="inline-flex items-center gap-2 font-bold text-foreground">
                <PackageCheck className="h-[18px] w-[18px] text-[#165C39] dark:text-emerald-300" aria-hidden="true" />
                {t("prime.pickup.title")}
            </h2>
            <p dir={dir} className="text-left text-[13px] text-muted">
                {waiting.parcels === 0 ? t("prime.pickup.none") : t("prime.pickup.waiting", { count: waiting.parcels, cash: formatCount(Math.round(waiting.cash)) })}
            </p>
            <button
                type="button"
                data-prime-pickup-open
                onClick={() => setOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[var(--card-border)] px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-black/[0.04] dark:hover:bg-white/10"
            >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {t("prime.pickup.open")}
            </button>
            {open && <PrimePickupDialog waiting={waiting} admin={admin} onClose={() => setOpen(false)} />}
        </section>
    );
}
