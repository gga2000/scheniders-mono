"use client";

import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { useLanguage } from "@/hooks/use-language";
import { useCopiedPieces } from "@/hooks/use-piece-check";
import type { Product } from "@/lib/supabase";

const loadDialog = () => import("./copied-pieces-dialog").then((m) => m.CopiedPiecesDialog);

/** One quiet row above the products: a piece's code was copied onto pieces that are not the shop's. Nothing when none was. */
export function CopiedPiecesStrip({ products }: { products: readonly Product[] }) {
    const { t } = useLanguage();
    const checking = useMemo(() => products.some((p) => p.check_by), [products]);
    const pieces = useCopiedPieces(checking);
    const [open, setOpen] = useState(false);
    const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const close = () => setOpen(false);
    if (pieces.length === 0) return null;
    const [first] = pieces;
    return (
        <>
            <section className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2" data-testid="copied-pieces-strip">
                <Copy className="h-4 w-4 shrink-0 text-[#C81E32] dark:text-[#F87171]" aria-hidden="true" />
                <p className="min-w-0 flex-1 truncate text-left text-sm text-foreground" dir="auto">
                    {pieces.length === 1
                        ? t("pieceCheck.copied.stripOne", {
                              name: byId.get(first.product_id)?.name ?? first.serial,
                              times: t("pieceCheck.times", { count: first.times }),
                              phones: t("pieceCheck.phones", { count: first.phones }),
                          })
                        : t("pieceCheck.copied.strip", { count: pieces.length })}
                </p>
                <button
                    type="button"
                    onPointerEnter={() => warmPart(loadDialog)}
                    onClick={() => setOpen(true)}
                    className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-[var(--background)]"
                    data-testid="copied-pieces-open"
                >
                    {t("pieceCheck.copied.open")}
                </button>
            </section>
            {open && <LazyPart load={loadDialog} when props={{ pieces, productOf: (id: string) => byId.get(id), onClose: close }} onFail={close} />}
        </>
    );
}
