"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useStoreEditorCodes } from "@/hooks/use-store-editor-codes";
import { cn } from "@/lib/utils";
import { CARD, Pill, QUIET_BTN } from "../offers-ui";

/** The codes the store editor made before this page: shown, changed there. */
export function OldCodes() {
    const { t } = useLanguage();
    const codes = useStoreEditorCodes();
    if (!codes.data || codes.data.length === 0) return null;
    return (
        <section className={cn(CARD, "flex flex-wrap items-center gap-x-6 gap-y-4 px-6 py-5")} data-testid="offer-codes-old">
            <div className="flex flex-col gap-1">
                <h2 className="text-left text-sm font-black text-foreground">{t("offers.cd.old")}</h2>
                <p className="text-left text-xs text-muted" dir="auto">
                    {t("offers.cd.oldHint")}
                </p>
            </div>
            <div className="flex flex-1 flex-wrap gap-2">
                {codes.data.map((c) => (
                    <Pill key={c.code}>
                        <span className={cn("font-mono", c.enabled === false && "line-through opacity-60")}>{c.code}</span>
                    </Pill>
                ))}
            </div>
            <Link href="/store/edit?screen=discounts" className={cn(QUIET_BTN, "h-10")}>
                {t("offers.cd.oldOpen")}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
        </section>
    );
}
