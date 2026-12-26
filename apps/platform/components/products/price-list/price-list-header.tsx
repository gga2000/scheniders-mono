"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/** The page's name with a way back to Products, what the link did, and what can be done with the list. */
export function PriceListHeader({ numbers, note, children }: { numbers?: ReactNode; note?: ReactNode; children?: ReactNode }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <Link
                href="/products"
                aria-label={t("priceList.back")}
                title={t("priceList.back")}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-muted transition-colors hover:border-[var(--ink)] hover:text-foreground max-md:hidden"
            >
                <ArrowLeft className="h-4 w-4" aria-hidden />
            </Link>
            <div>
                <h1 dir={dir} className="text-left text-[30px] font-black leading-tight tracking-[-0.03em] text-foreground max-md:sr-only">{t("priceList.title")}</h1>
                <p dir={dir} className="text-left text-sm text-muted">{t("priceList.sub")}</p>
            </div>
            {numbers}
            <div className="ms-auto flex flex-wrap items-center gap-3">
                {note}
                {children}
            </div>
        </header>
    );
}
