"use client";

import { FirstLine } from "@/components/layout/first-line";
import { useLanguage } from "@/hooks/use-language";
import { usePaintFirstText } from "@/hooks/use-first-text";

/** The saved views' panel before its counts arrive, at its size (two rows of views, one on a wide screen), so nothing below it jumps. */
export function CustomerViewsLoading() {
    return <div aria-hidden className="h-[130px] 2xl:h-[78px] rounded-3xl border border-(--card-border) bg-(--card-bg) animate-pulse" />;
}

/** A customer's text (lib/boot/first-page.ts), each line where the card has it, with the buttons' room left empty. */
function FirstCustomerText() {
    return (
        <>
            <div className="w-[264px] shrink-0 space-y-2">
                <FirstLine field="name" dir="auto" className="text-[17px] font-bold tracking-tight text-foreground" />
                <FirstLine field="phone" className="font-mono text-[14px] font-bold tabular-nums text-foreground" />
            </div>
            <FirstLine field="orders" dir="auto" className="min-w-0 flex-1 text-[13px] font-bold text-foreground" />
            <FirstLine field="place" dir="auto" className="w-[190px] shrink-0 text-right text-[14.5px] font-bold text-foreground" />
            <FirstLine field="spent" className="w-[170px] shrink-0 text-right text-[23px] font-extrabold tabular-nums tracking-tight text-foreground" />
            <div className="w-[270px] shrink-0" />
        </>
    );
}

/** The wide customer cards before the first page of the list arrives: they hold the first customers' text once it is read. */
export function CustomerCardsLoading() {
    usePaintFirstText();
    return (
        <div aria-hidden className="flex flex-col gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
                <div
                    key={i}
                    data-first="customers"
                    data-row={i}
                    // The script marks an outline it has filled; React never sets that mark.
                    suppressHydrationWarning
                    className="bg-(--card-bg) rounded-[20px] border border-(--card-border) h-40 animate-pulse data-filled:animate-none"
                >
                    <div className="hidden h-full items-center gap-5 pl-14 pr-4 in-data-filled:flex"><FirstCustomerText /></div>
                </div>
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
