"use client";

import Link from "next/link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { CreditBook } from "@/lib/customer-credit";
import { formatBaghdadShortDate, formatPhoneDisplay } from "@/lib/customer-format";
import { formatIQD } from "@/lib/utils";
import { CreditStatePill } from "./credit-state-pill";

/** One credit in the book: who has it, why, who gave it and what is left. Opens the customer. */
export function CreditBookRow({ credit }: { credit: CreditBook["credits"][number] }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    return (
        <li>
            {/* Customers are addressed by the number without its leading 0. */}
            <Link href={`/customers/${credit.phone.slice(1)}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-[var(--background)]">
                <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm">
                        <bdi className="min-w-0 truncate font-bold text-foreground">{credit.customer_name ?? formatPhoneDisplay(credit.phone)}</bdi>
                        {credit.customer_name && <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{formatPhoneDisplay(credit.phone)}</span>}
                    </p>
                    <p dir={dir} className="mt-0.5 truncate text-left text-xs text-muted" title={credit.note ?? undefined}>
                        {[
                            credit.note ?? t(`credit.reason.${credit.reason}`),
                            formatBaghdadShortDate(credit.given_at, language),
                            credit.given_by_name && t("credit.by", { name: `\u2068${credit.given_by_name}\u2069` }),
                        ].filter(Boolean).join(" · ")}
                    </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[15px] font-extrabold tabular-nums text-foreground">{formatIQD(credit.amount_iqd)}</span>
                    <CreditStatePill credit={credit} />
                </div>
            </Link>
        </li>
    );
}
