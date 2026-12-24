"use client";

import { RotateCcw, ShieldCheck, Wallet } from "lucide-react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { PlanGate } from "@/components/plans/plan-gate";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useWinBackDay } from "@/hooks/use-win-back";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { WinBackDesk } from "./win-back-desk";
import { CARD, DISPLAY } from "./win-back-look";

/**
 * «رجّع زباينك» (board pick A «the desk», Ali 24 Dec): today's 20 quiet
 * customers, the ready message in the middle, and who came back on the red
 * hill. Fermi sends nothing: each tap opens the shop's own WhatsApp with the
 * message written, and a person presses send there.
 */
export function WinBackPage() {
    const { t } = useLanguage();
    return (
        <div className={cn(balooArabic.variable, balooDigits.variable, "bidi-text flex flex-col gap-5 p-6 md:p-8")}>
            <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-80">
                    <h1 className={cn("text-[34px] font-bold leading-tight text-foreground", DISPLAY)}>{t("winBack.title")}</h1>
                    <p className="mt-1 max-w-[70ch] text-sm text-muted">{t("winBack.sub")}</p>
                </div>
                <ul className="flex flex-wrap gap-2 text-[13px] font-semibold text-foreground">
                    <li className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground/[0.07] px-3"><ShieldCheck className="h-4 w-4" aria-hidden="true" />{t("winBack.rule.once")}</li>
                    <li className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground/[0.07] px-3"><Wallet className="h-4 w-4" aria-hidden="true" />{t("winBack.rule.free")}</li>
                </ul>
            </header>
            <PlanGate feature="whatsapp.broadcast">
                <WinBackBody />
            </PlanGate>
        </div>
    );
}

function WinBackBody() {
    const { t } = useLanguage();
    const { can, isLoading } = usePermission();
    if (!isLoading && !can(PERMISSIONS.EDIT_CUSTOMERS)) {
        return <p className={cn(CARD, "px-6 py-16 text-center text-sm text-muted")}>{t("winBack.noAccess")}</p>;
    }
    return <WinBackLoaded />;
}

function WinBackLoaded() {
    const { t } = useLanguage();
    const { data: day, isError, isFetching, refetch } = useWinBackDay();
    if (day) return <WinBackDesk day={day} />;
    if (isError) {
        return (
            <div role="alert" className={cn(CARD, "flex flex-col items-center gap-4 px-6 py-16 text-center")}>
                <p className="font-semibold text-foreground">{t("winBack.failed")}</p>
                <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-(--background) disabled:opacity-60">
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {t("winBack.retry")}
                </button>
            </div>
        );
    }
    return (
        <div aria-busy="true" className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)_250px] 2xl:grid-cols-[360px_minmax(0,1fr)_300px]">
            {[0, 1, 2].map((i) => <div key={i} className="h-[560px] animate-pulse rounded-[22px] bg-foreground/[0.05]" />)}
        </div>
    );
}
