"use client";

import { Loader2 } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { ToChoose } from "@/lib/product-photos/next-steps";
import { GoldLine } from "./gold-line";

/** How many of the new photos the gold line shows. */
const PEEK = 3;

interface ReadyCardProps {
    /** What waits for a choice, single photos and sets. */
    line: readonly ToChoose[];
    /** Photos still being made, those only asked for on this device too. */
    working: number;
    onChoose: () => void;
}

/** The one thing to do first on the photo page: finished photos to choose from. Below it, what is still being made. */
export function ReadyCard({ line, working, onChoose }: ReadyCardProps) {
    const { t } = useLanguage();
    const products = new Set(line.map(({ productId }) => productId)).size;
    if (line.length + working === 0) return null;
    return (
        <div data-testid="ready-card" className="space-y-2">
            {line.length > 0 && <GoldLine pictures={line.slice(0, PEEK)} text={t("photos.next.ready", { count: products })} action={t("photos.next.start")} onOpen={onChoose} />}
            {working > 0 && (
                <p role="status" className="flex items-center gap-2 px-1 text-sm font-medium text-[var(--foreground-muted)]">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    {t("photos.pro.working", { count: working })}
                </p>
            )}
        </div>
    );
}
