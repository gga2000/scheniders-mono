"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { CUSTOMER_ROW_PX } from "./customers-list";

/** The customers before they are in: grey rows of the same size. */
export function CustomerRowsOutline() {
    const { t } = useLanguage();
    return (
        <ul role="status" aria-label={t("common.loading")} data-testid="phone-customers-loading" className="overflow-hidden rounded-[24px] bg-(--card-bg)">
            {Array.from({ length: 8 }, (_, index) => (
                <li key={index} style={{ height: CUSTOMER_ROW_PX }} className="flex items-center gap-3 border-(--card-border)/60 px-3 not-first:border-t">
                    <span className="h-14 w-14 shrink-0 rounded-2xl bg-foreground/[0.06]" />
                    <span className="flex-1 space-y-2.5"><span className="block h-4 w-32 rounded-full bg-foreground/[0.08]" /><span className="block h-3 w-24 rounded-full bg-foreground/[0.06]" /></span>
                    <span className="h-14 w-14 rounded-2xl bg-foreground/[0.05]" />
                </li>
            ))}
        </ul>
    );
}

/** The phone's Customers page while its code is on the way. */
export function CustomersOutline() {
    return (
        <div dir={useTextDir()} className="space-y-3 px-4 pb-6 pt-1">
            <div className="flex gap-2"><span className="h-12 flex-1 rounded-full bg-(--card-bg)" /><span className="h-12 w-12 rounded-full bg-(--card-bg)" /></div>
            <div className="flex gap-2">{Array.from({ length: 4 }, (_, index) => <span key={index} className="h-11 w-20 rounded-full bg-(--card-bg)" />)}</div>
            <CustomerRowsOutline />
        </div>
    );
}
