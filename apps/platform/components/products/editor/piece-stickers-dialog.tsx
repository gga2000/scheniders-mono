"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { PIECE_STICKERS_MAX } from "@scheniders/shared";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { PRIMARY_BTN } from "@/components/offers/offers-ui";
import { QuantityStepper } from "@/components/products/stock/quantity-stepper";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMakePieceStickers } from "@/hooks/use-piece-check";
import { toast } from "@/hooks/use-toast";
import { printHtmlDocument } from "@/lib/print-html";
import { pieceStickersHtml, STICKER_PAPERS, STICKER_SHEET_MM, STICKERS_PER_RECEIPT, type StickerPaper } from "@/lib/serials/piece-stickers";
import { cn } from "@/lib/utils";

interface PieceStickersDialogProps {
    product: { id: string; name: string };
    shop: string;
    storeUrl: string;
    onClose: () => void;
}

const PX_PER_MM = 96 / 25.4;
/** The preview's sheet, as wide as its column lets it be. */
const PREVIEW_WIDTH_PX = 240;
/** Letters no piece will have together: scanning the preview finds nothing. */
const SAMPLE_CODE = "XXXXXXXXXX";

/** How many stickers, on which paper, and the sheet as it will come out. The codes are made on print. */
export function PieceStickersDialog({ product, shop, storeUrl, onClose }: PieceStickersDialogProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [count, setCount] = useState(STICKERS_PER_RECEIPT);
    const [paper, setPaper] = useState<StickerPaper>("receipt");
    const make = useMakePieceStickers();

    const print = () =>
        make.mutate(
            { productId: product.id, count },
            {
                onSuccess: (codes) => {
                    printHtmlDocument(pieceStickersHtml({ shop, storeUrl, codes, paper }));
                    onClose();
                },
                onError: (error) => {
                    console.error("[piece-check]", error);
                    toast.error(t("pieceCheck.stickers.failed"));
                },
            },
        );

    const sheet = STICKER_SHEET_MM[paper];
    const scale = PREVIEW_WIDTH_PX / (sheet.width * PX_PER_MM);
    const shown = paper === "receipt" ? Math.min(Math.max(count, 1), STICKERS_PER_RECEIPT) : 1;

    return (
        <Dialog open onOpenChange={(open) => !open && !make.isPending && onClose()}>
            <DialogContent className="md:max-w-2xl" data-testid="piece-stickers-dialog">
                <DialogHeader>
                    <DialogTitle dir="auto" className="text-left">{t("pieceCheck.stickers.title", { name: product.name })}</DialogTitle>
                    <DialogDescription dir={textDir} className="text-left">{t("pieceCheck.stickers.hint")}</DialogDescription>
                </DialogHeader>
                <div className="mt-6 grid grid-cols-[1fr_auto] gap-8">
                    <div className="flex flex-col gap-6">
                        <div>
                            <p dir={textDir} className="mb-2 text-left text-[13px] font-semibold text-foreground">{t("pieceCheck.stickers.count")}</p>
                            <QuantityStepper value={count} onChange={(next) => setCount(Math.min(next, PIECE_STICKERS_MAX))} label={t("pieceCheck.stickers.count")} />
                        </div>
                        <div role="radiogroup" aria-label={t("pieceCheck.stickers.paper")}>
                            <p dir={textDir} className="mb-2 text-left text-[13px] font-semibold text-foreground">{t("pieceCheck.stickers.paper")}</p>
                            <div className="flex flex-col gap-2">
                                {STICKER_PAPERS.map((choice) => (
                                    <button
                                        key={choice}
                                        type="button"
                                        role="radio"
                                        aria-checked={paper === choice}
                                        onClick={() => setPaper(choice)}
                                        className={cn(
                                            "rounded-xl border p-3 transition-colors",
                                            paper === choice ? "border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]" : "border-[var(--card-border)] hover:border-foreground/40",
                                        )}
                                    >
                                        <span dir={textDir} className="block text-left text-sm font-semibold text-foreground">{t(`pieceCheck.stickers.${choice}`)}</span>
                                        <span dir={textDir} className="mt-0.5 block text-left text-xs text-muted">
                                            {t(`pieceCheck.stickers.${choice}Hint`, { count: STICKERS_PER_RECEIPT })}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="grid h-[384px] w-[272px] place-items-center rounded-2xl bg-[var(--card-border)]/40">
                        <div className="overflow-hidden rounded-md bg-white shadow-[0_2px_12px_rgb(0_0_0/0.12)]" style={{ width: PREVIEW_WIDTH_PX, height: sheet.height * PX_PER_MM * scale }}>
                            <iframe
                                title={t("pieceCheck.stickers.preview")}
                                sandbox=""
                                tabIndex={-1}
                                srcDoc={pieceStickersHtml({ shop, storeUrl, codes: Array.from({ length: shown }, () => SAMPLE_CODE), paper })}
                                className="pointer-events-none block origin-top-left border-0"
                                style={{ width: `${sheet.width}mm`, height: `${sheet.height}mm`, transform: `scale(${scale})` }}
                            />
                        </div>
                    </div>
                </div>
                <div className="mt-6 flex justify-end">
                    <button type="button" className={PRIMARY_BTN} disabled={count < 1 || make.isPending} onClick={print} data-testid="print-piece-stickers">
                        <Printer className="h-4 w-4" aria-hidden="true" />
                        {t("pieceCheck.stickers.print", { count })}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
