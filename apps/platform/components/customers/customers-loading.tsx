"use client";

import { useLanguage } from "@/hooks/use-language";

/** The saved views' panel before its counts arrive, at its size (two rows of views, one on a wide screen), so nothing below it jumps. */
export function CustomerViewsLoading() {
    return <div aria-hidden className="h-[130px] 2xl:h-[78px] rounded-3xl border border-(--card-border) bg-(--card-bg) animate-pulse" />;
}

/** The wide customer cards before the first page of the list arrives. */
export function CustomerCardsLoading() {
    return (
        <div aria-hidden className="flex flex-col gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="bg-(--card-bg) rounded-[20px] border border-(--card-border) h-40 animate-pulse" />
            ))}
        </div>
    );
}

/** The whole Customers page while its code downloads: the shape it opens on. */
export function CustomersLoading() {
    const { t } = useLanguage();
    return (
        <div className="customers-page min-h-screen px-6 max-md:px-4 md:px-8 pt-4 max-md:pt-1 pb-8 bg-background">
            <div className="max-w-[1920px] mx-auto space-y-3">
                <h1 className="flex h-10 items-center text-3xl font-bold tracking-tight text-foreground max-md:hidden">{t("customers.title")}</h1>
                <CustomerViewsLoading />
                <div aria-hidden className="py-1.5">
                    <div className="h-[58px] rounded-2xl border border-(--card-border) bg-(--card-bg) animate-pulse" />
                </div>
                <CustomerCardsLoading />
            </div>
        </div>
    );
}
