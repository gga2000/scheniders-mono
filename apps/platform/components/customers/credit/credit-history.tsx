"use client";

import { Undo2 } from "lucide-react";
import { useTakeBackCredit } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { creditState, type CreditCard } from "@/lib/customer-credit";
import { formatBaghdadShortDate } from "@/lib/customer-format";
import { baghdadDayKey } from "@/lib/order-window";
import { formatIQD } from "@/lib/utils";
import { CreditStatePill } from "./credit-state-pill";

/** The credits this number already had, and a way to take back one that still waits. */
export function CreditHistory({ credits }: { credits: CreditCard["credits"] }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const takeBack = useTakeBackCredit();
    if (credits.length === 0) return null;

    const undo = (id: string) =>
        takeBack.mutate(id, {
            onSuccess: (done) => (done ? toast.success(t("credit.tookBack")) : toast.warning(t("credit.alreadyGone"))),
            onError: () => toast.error(t("credit.error.takeBackFailed")),
        });

    return (
        <section className="border-t border-[var(--card-border)] px-4 py-3">
            <h4 dir={dir} className="mb-1.5 text-left text-xs font-semibold text-muted max-md:text-start max-md:text-[15px]">{t("credit.history")}</h4>
            <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto max-md:max-h-none">
                {credits.map((credit) => (
                    <li key={credit.id} className="flex min-h-9 items-center gap-2 text-[12.5px] max-md:min-h-14 max-md:text-[16px]">
                        <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2">
                                <span className="font-bold tabular-nums text-foreground">{formatIQD(credit.amount_iqd)}</span>
                                <CreditStatePill credit={credit} />
                            </p>
                            <p dir={dir} className="truncate text-left text-[11.5px] text-muted max-md:text-start max-md:text-[14px]" title={credit.note ?? undefined}>
                                {[
                                    credit.note ?? t(`credit.reason.${credit.reason}`),
                                    formatBaghdadShortDate(credit.given_at, language),
                                    credit.given_by_name,
                                ].filter(Boolean).join(" · ")}
                            </p>
                        </div>
                        {credit.can_take_back && creditState(credit, baghdadDayKey()) === "waiting" && (
                            <button
                                type="button"
                                onClick={() => undo(credit.id)}
                                disabled={takeBack.isPending}
                                title={t("credit.takeBack")}
                                aria-label={t("credit.takeBack")}
                                className="grid size-8 shrink-0 place-items-center rounded-lg max-md:size-11 text-muted transition-colors hover:bg-[var(--background)] hover:text-foreground disabled:opacity-50"
                            >
                                <Undo2 className="size-4" aria-hidden="true" />
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
