"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { HandCoins, X } from "lucide-react";
import { Dialog, DialogClose, DialogTitle, SheetContent } from "@scheniders/ui/dialog";
import { useCreditBook } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";
import { CreditBookRow } from "./credit-book-row";
import { CreditRulesForm } from "./credit-rules-form";

/** «أرصدة الترضية» on the Customers page, for the shop's admins: this month, the limits and every credit. */
export function CreditBookButton({ className }: { className: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const book = useCreditBook(open);

    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={className} data-credit-book-button="">
                <HandCoins className="h-4 w-4" aria-hidden="true" /> {t("credit.book.open")}
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <AnimatePresence>
                    {open && (
                        <SheetContent aria-describedby={undefined} data-credit-book="">
                            <header className="flex shrink-0 items-start gap-3 border-b border-[var(--card-border)] px-5 py-4">
                                <div className="min-w-0 flex-1">
                                    <DialogTitle dir={dir} className="text-left text-xl font-extrabold tracking-tight">{t("credit.book.open")}</DialogTitle>
                                    <p dir={dir} className="mt-0.5 text-left text-[13px] text-muted">{t("credit.book.sub")}</p>
                                </div>
                                <DialogClose asChild>
                                    <button type="button" className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--card-border)] text-muted hover:bg-[var(--background)]" aria-label={t("common.close")}>
                                        <X className="h-4 w-4" />
                                    </button>
                                </DialogClose>
                            </header>
                            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
                                {book.data ? (
                                    <>
                                        <dl className="grid shrink-0 grid-cols-3 overflow-hidden rounded-2xl bg-[#6a2a35] text-white">
                                            {([
                                                ["givenMonth", book.data.given_month_iqd],
                                                ["usedMonth", book.data.used_month_iqd],
                                                ["waiting", book.data.waiting_iqd],
                                            ] as const).map(([key, amount]) => (
                                                <div key={key} className="flex flex-col-reverse justify-end gap-1 border-l border-white/10 px-4 py-4 first:border-l-0">
                                                    <dt dir={dir} className="text-left text-xs text-white/75">{t(`credit.book.${key}`)}</dt>
                                                    <dd className="text-xl font-extrabold tabular-nums text-[#ffd29a]">{formatIQD(amount)}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                        <CreditRulesForm key={`${book.data.staff_max_iqd}-${book.data.days}`} staffMax={book.data.staff_max_iqd} days={book.data.days} />
                                        {book.data.credits.length > 0 ? (
                                            <section className="shrink-0">
                                                <ul className="divide-y divide-[var(--card-border)] overflow-hidden rounded-2xl border border-[var(--card-border)]">
                                                    {book.data.credits.map((credit) => <CreditBookRow key={credit.id} credit={credit} />)}
                                                </ul>
                                                {book.data.credits.length === 200 && <p dir={dir} className="mt-2 text-left text-xs text-muted">{t("credit.book.last")}</p>}
                                            </section>
                                        ) : (
                                            <div className="shrink-0 rounded-2xl border border-dashed border-[var(--card-border)] px-6 py-10 text-center">
                                                <p dir={dir} className="text-sm font-bold text-foreground">{t("credit.book.empty")}</p>
                                                <p dir={dir} className="mx-auto mt-1 max-w-[34ch] text-[13px] leading-relaxed text-muted">{t("credit.book.emptyHint")}</p>
                                            </div>
                                        )}
                                    </>
                                ) : book.isError ? (
                                    <div className="rounded-2xl border border-[var(--card-border)] p-8 text-center">
                                        <p dir={dir} className="mb-4 text-sm text-foreground">{t("credit.loadFailed")}</p>
                                        <button type="button" onClick={() => void book.refetch()} className="h-11 rounded-xl bg-foreground px-5 text-sm font-semibold text-background">{t("credit.retry")}</button>
                                    </div>
                                ) : (
                                    [88, 168, 240].map((height) => <div key={height} style={{ height }} className="shrink-0 animate-pulse rounded-2xl bg-[var(--background)]" />)
                                )}
                            </div>
                        </SheetContent>
                    )}
                </AnimatePresence>
            </Dialog>
        </>
    );
}
