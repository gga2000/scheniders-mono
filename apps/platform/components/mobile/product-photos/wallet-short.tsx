"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { BILLING_PAY_PATH } from "@/lib/billing/lock-routes";

/** The wallet was too low for what was tapped, and where to fill it. */
export function WalletShort() {
    const { t } = useLanguage();
    const inPlayApp = usePlayApp();
    return (
        <div role="alert" className="flex items-center gap-3 rounded-2xl bg-[var(--card-bg)] py-1.5 pe-1.5 ps-4 text-start text-sm font-medium text-foreground">
            <span className="min-w-0 flex-1 py-2">{t("photos.pro.refused.wallet")}</span>
            {!inPlayApp && <QuietLink href={BILLING_PAY_PATH} className="flex h-11 items-center rounded-xl bg-foreground px-4 font-bold text-background">{t("photos.pro.topUp")}</QuietLink>}
        </div>
    );
}
