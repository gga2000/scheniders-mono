"use client";

import { Copy, MessageCircle, ShieldAlert, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { QuietLink } from "@/components/layout/quiet-link";
import { useFermiCaught } from "@/hooks/use-fermi-caught";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { Caught, CaughtKind } from "@/lib/fermi-caught";
import { getOrderAge } from "@/lib/order-format-utils";
import { formatCount } from "@/lib/utils";

const ICON: Record<CaughtKind, LucideIcon> = { repeat: Copy, refuser: ShieldAlert, confirmed: MessageCircle };

/**
 * «فيرمي انتبهلك هالأسبوع»: what Fermi did by itself in the last seven days, each
 * with its orders one press away (Ali's vote, 24 Dec). Counts only, no money.
 * A week with nothing to say has no line, and neither has a failed read.
 */
export function FermiCaught() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { data: lines } = useFermiCaught();
    if (!lines?.length) return null;
    return (
        <section data-testid="fermi-caught" className="pastel-card flex flex-wrap items-center gap-x-6 gap-y-3 p-4 md:p-5">
            <h2 dir={dir} className="shrink-0 text-[15px] font-bold text-foreground">
                {t("caught.title")}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
                {lines.map((line) => (
                    <CaughtLine key={line.kind} line={line} />
                ))}
            </div>
        </section>
    );
}

function CaughtLine({ line }: { line: Caught }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const Icon = ICON[line.kind];
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-testid={`fermi-caught-${line.kind}`}
                    className="inline-flex h-11 items-center gap-3 rounded-full border border-[var(--card-border)] bg-[var(--background)] pl-1.5 pr-4 text-sm font-semibold text-foreground hover:border-[#d91f36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d91f36] data-[state=open]:border-[#d91f36]"
                >
                    <span className="grid h-8 min-w-8 place-items-center rounded-full bg-[#d91f36] px-2 text-[15px] font-bold tabular-nums text-white">
                        {formatCount(line.total)}
                    </span>
                    <span dir={dir}>{t(`caught.${line.kind}`)}</span>
                    <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[340px] rounded-2xl border-[var(--card-border)] bg-[var(--card-bg)] p-2">
                <ul className="grid">
                    {line.orders.map((order) => (
                        <li key={order.id}>
                            <QuietLink
                                href={`/orders?order=${order.id}`}
                                className="flex h-11 items-center gap-3 rounded-xl px-3 hover:bg-[var(--background)]"
                            >
                                <span dir="auto" className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-foreground">
                                    {order.customer_name || "—"}
                                </span>
                                <span className="shrink-0 text-xs tabular-nums text-muted">#{order.order_id}</span>
                                <span dir={dir} className="shrink-0 text-xs text-muted">{getOrderAge(order.at, language)}</span>
                            </QuietLink>
                        </li>
                    ))}
                </ul>
                {line.total > line.orders.length && (
                    <p dir={dir} className="px-3 pb-1 pt-2 text-left text-xs text-muted">
                        {t("caught.latest", { count: line.orders.length })}
                    </p>
                )}
            </PopoverContent>
        </Popover>
    );
}
