"use client";

import Link from "next/link";
import { ClipboardList, Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { ContactSupportButton } from "@/components/support/contact-support-button";

/**
 * What a store that is not switched on for the platform Al-Waseet account
 * sees in place of the Waseet buttons, which every /api/waseet route refuses
 * for it (C8): that it is not on yet, how to ask for it, and how to ship
 * meanwhile. `note` adds a line for the screen it sits on.
 */
export function WaseetNotEnabled({ note }: { note?: string }) {
    const { t } = useLanguage();
    const title = t("waseet.notEnabled.title");

    return (
        <section className="pastel-card p-6" data-testid="waseet-not-enabled">
            <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                    <Truck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1.5">
                    <h3 className="text-left text-base font-bold text-foreground" dir="auto">{title}</h3>
                    <p className="text-left text-sm text-muted-foreground" dir="auto">{t("waseet.notEnabled.body")}</p>
                    <p className="text-left text-sm text-muted-foreground" dir="auto">{t("waseet.notEnabled.manual")}</p>
                    {note && <p className="text-left text-sm text-muted-foreground" dir="auto">{note}</p>}
                </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
                <ContactSupportButton errorCode="waseet.notEnabled.title" errorMessage={title} />
                <Link
                    href="/orders"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-[var(--foreground-muted)]"
                >
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    {t("waseet.notEnabled.orders")}
                </Link>
            </div>
        </section>
    );
}
