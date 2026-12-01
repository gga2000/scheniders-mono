"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWaseetAccess } from "@/hooks/use-waseet-access";
import { WaseetNotEnabled } from "./waseet-not-enabled";

/**
 * Shows a Waseet screen only where its calls can work (C8). A store that is
 * not switched on for the platform Al-Waseet account sees why and what to do
 * instead; with `needs="money"`, a member who may not see the account's money
 * hears who can. If the check itself fails the screen shows as before, and
 * the /api/waseet routes still refuse what is not allowed.
 */
export function WaseetGate({ children, note, needs }: { children: ReactNode; note?: string; needs?: "money" }) {
    const { t } = useLanguage();
    const access = useWaseetAccess();

    if (access.isPending) {
        return (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground" aria-busy="true">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t("waseet.loading")}
            </div>
        );
    }
    if (access.data && !access.data.enabled) return <WaseetNotEnabled note={note} />;
    if (needs === "money" && access.data && !access.data.canSeeMoney) {
        return (
            <section className="pastel-card p-6" data-testid="waseet-owner-only">
                <p className="text-left text-sm text-muted-foreground" dir="auto">{t("finances.payouts.ownerOnly")}</p>
            </section>
        );
    }
    return <>{children}</>;
}
