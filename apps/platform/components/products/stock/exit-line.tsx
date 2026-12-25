"use client";

import { ProductThumb } from "@/components/offers/offers-ui";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import { LOSS_COLORS, type ExitLine } from "@/lib/products/stock-exits";
import { formatCount } from "@/lib/utils";

/** One product that left without a sale: how many, why, what it cost, and who wrote it. */
export function ExitLineRow({ line, cost }: { line: ExitLine; cost: string | null }) {
    const { t, language } = useLanguage();
    const color = line.kind in LOSS_COLORS ? LOSS_COLORS[line.kind as keyof typeof LOSS_COLORS] : null;
    const facts = [
        formatBaghdadDate(line.at, language),
        line.who ? t("stockTab.exits.by", { name: line.who }) : null,
        line.order_ref ? t("stockTab.exits.order", { number: line.order_ref }) : null,
    ].filter(Boolean);
    return (
        <li className="grid grid-cols-[44px_minmax(0,1fr)_170px_120px] items-center gap-x-4 px-6 py-3" data-testid="stock-exit-line">
            <ProductThumb src={line.image_url} size={44} />
            <div className="min-w-0">
                <p dir="auto" className="truncate text-left text-base font-bold text-foreground">
                    <bdi>{line.product_name}</bdi>
                    {line.variant_name && <bdi className="font-semibold text-muted"> · {line.variant_name}</bdi>}
                </p>
                <p dir="auto" className="truncate text-left text-sm text-muted">
                    {facts.join(" · ")}
                </p>
                {line.note && (
                    <p dir="auto" className="text-left text-sm text-foreground">
                        {line.note}
                    </p>
                )}
            </div>
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-[var(--card-border)]" style={color ? { background: color, borderColor: color } : undefined} aria-hidden />
                {t(`stockTab.exits.kind.${line.kind}`)}
            </span>
            <span className="text-left">
                <span className="block text-base font-bold tabular-nums text-foreground">{line.kind === "found" ? `+${formatCount(line.pieces)}` : formatCount(line.pieces)}</span>
                {cost && <span className="block text-sm tabular-nums text-muted">{cost}</span>}
            </span>
        </li>
    );
}
