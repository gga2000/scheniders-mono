"use client";

import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { ProductThumb } from "@/components/offers/offers-ui";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { CopiedPiece } from "@/hooks/use-piece-check";
import { formatBaghdadDate } from "@/lib/baghdad-date";
import type { Product } from "@/lib/supabase";

interface CopiedPiecesDialogProps {
    pieces: readonly CopiedPiece[];
    productOf: (id: string) => Product | undefined;
    onClose: () => void;
}

/** Each copied code: whose piece it is, the order it went out on, and how many phones checked it. */
export function CopiedPiecesDialog({ pieces, productOf, onClose }: CopiedPiecesDialogProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-3xl" data-testid="copied-pieces-dialog">
                <DialogHeader>
                    <DialogTitle className="text-left">{t("pieceCheck.copied.title")}</DialogTitle>
                    <DialogDescription dir={textDir} className="text-left">{t("pieceCheck.copied.hint")}</DialogDescription>
                </DialogHeader>
                <table className="mt-5 w-full table-fixed text-left">
                    <thead>
                        <tr className="border-b border-[var(--card-border)] text-xs text-muted">
                            <th className="pb-2 font-semibold">{t("products.list.product")}</th>
                            <th className="w-[140px] pb-2 font-semibold">{t("pieceCheck.copied.order")}</th>
                            <th className="w-[130px] pb-2 font-semibold">{t("pieceCheck.copied.checks")}</th>
                            <th className="w-[110px] pb-2 font-semibold">{t("pieceCheck.copied.last")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pieces.map((piece) => {
                            const product = productOf(piece.product_id);
                            return (
                                <tr key={piece.serial} className="border-b border-[var(--card-border)] last:border-0">
                                    <td className="py-3 pr-3">
                                        <span className="flex min-w-0 items-center gap-3">
                                            <ProductThumb src={product?.image_url} size={44} />
                                            <span className="min-w-0">
                                                {product && <span className="block truncate text-sm font-semibold text-foreground" dir="auto">{product.name}</span>}
                                                <span className="block truncate text-xs tabular-nums text-muted">{piece.serial}</span>
                                            </span>
                                        </span>
                                    </td>
                                    <td className="py-3">
                                        <Link href={`/orders?order=${piece.order_id}`} className="block text-sm font-semibold tabular-nums text-foreground underline decoration-[var(--card-border)] underline-offset-4 hover:decoration-current">
                                            {piece.order_number}
                                        </Link>
                                        <span className="block text-xs tabular-nums text-muted">{formatBaghdadDate(piece.sold_at)}</span>
                                    </td>
                                    <td className="py-3">
                                        <span className="block text-sm font-semibold text-foreground">{t("pieceCheck.phones", { count: piece.phones })}</span>
                                        <span className="block text-xs text-muted">{t("pieceCheck.times", { count: piece.times })}</span>
                                    </td>
                                    <td className="py-3 text-sm tabular-nums text-foreground">{formatBaghdadDate(piece.last_at)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </DialogContent>
        </Dialog>
    );
}
