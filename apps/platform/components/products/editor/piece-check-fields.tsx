"use client";

import { useState } from "react";
import { Barcode, Link2, Printer, QrCode } from "lucide-react";
import { PIECE_CHECK_WAYS, pieceCheckPath, type PieceCheckWay } from "@scheniders/shared";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PieceStickersDialog } from "./piece-stickers-dialog";

interface PieceCheckFieldsProps {
    value: PieceCheckWay | null;
    onChange: (value: PieceCheckWay | null) => void;
    /** The product whose stickers can be printed: saved, with its check by sticker. */
    stickersFor?: string;
    productName: string;
}

const ICONS = { sticker: QrCode, box: Barcode };
const ACTION =
    "inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 text-[13px] max-md:h-11 max-md:text-[15px] font-semibold text-foreground hover:border-foreground/40";

/**
 * «فحص القطعة الأصلية»: the buyer scans the piece's code and the store says it
 * came from this shop. The code is a sticker the shop prints, or the number the
 * box already carries.
 */
export function PieceCheckFields({ value, onChange, stickersFor, productName }: PieceCheckFieldsProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const tenant = useTenant().data;
    const storeUrl = useStorefrontUrl(tenant?.slug ?? "", tenant?.id ?? null);
    const [printing, setPrinting] = useState(false);

    const copyLink = () =>
        navigator.clipboard.writeText(`${storeUrl}${pieceCheckPath()}`).then(
            () => toast.success(t("pieceCheck.linkCopied")),
            (error: unknown) => {
                console.error("[piece-check]", error);
                toast.error(t("pieceCheck.copyFailed"));
            },
        );

    return (
        <div className="mt-3 border-t border-[var(--card-border)] pt-3" data-testid="piece-check-fields">
            <div className="flex items-start justify-between gap-3">
                <label htmlFor="product-piece-check" dir={textDir} className="min-w-0 cursor-pointer text-left">
                    <span className="block text-[13px] font-semibold text-foreground max-md:text-[16px]">{t("pieceCheck.on")}</span>
                    <span className="mt-0.5 block text-xs text-muted">{t("pieceCheck.hint")}</span>
                </label>
                <Switch id="product-piece-check" checked={value !== null} onCheckedChange={(on) => onChange(on ? "sticker" : null)} />
            </div>
            {value && (
                <>
                    <div role="radiogroup" aria-label={t("pieceCheck.way")} className="mt-3 grid grid-cols-2 gap-2">
                        {PIECE_CHECK_WAYS.map((way) => {
                            const Icon = ICONS[way];
                            const on = value === way;
                            return (
                                <button
                                    key={way}
                                    type="button"
                                    role="radio"
                                    aria-checked={on}
                                    onClick={() => onChange(way)}
                                    className={cn(
                                        "flex flex-col items-start gap-0.5 rounded-xl border bg-[var(--card-bg)] p-3 transition-colors",
                                        on ? "border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]" : "border-[var(--card-border)] hover:border-foreground/40",
                                    )}
                                >
                                    <Icon className={cn("mb-1.5 h-5 w-5", on ? "text-foreground" : "text-muted")} aria-hidden="true" />
                                    <span dir={textDir} className="w-full text-left text-[13px] font-semibold text-foreground max-md:text-[16px]">{t(`pieceCheck.${way}`)}</span>
                                    <span dir={textDir} className="w-full text-left text-xs text-muted">{t(`pieceCheck.${way}Hint`)}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                        <p dir={textDir} className="min-w-0 text-left text-xs text-muted">
                            {t(value === "box" ? "pieceCheck.boxHow" : stickersFor ? "pieceCheck.stickerHow" : "pieceCheck.saveFirst")}
                        </p>
                        {value === "box" ? (
                            <button type="button" className={ACTION} onClick={() => void copyLink()}>
                                <Link2 className="h-4 w-4" aria-hidden="true" />
                                {t("pieceCheck.copyLink")}
                            </button>
                        ) : (
                            stickersFor && (
                                <button type="button" className={ACTION} onClick={() => setPrinting(true)}>
                                    <Printer className="h-4 w-4" aria-hidden="true" />
                                    {t("pieceCheck.print")}
                                </button>
                            )
                        )}
                    </div>
                </>
            )}
            {printing && stickersFor && (
                <PieceStickersDialog
                    product={{ id: stickersFor, name: productName }}
                    shop={tenant?.business_name ?? ""}
                    storeUrl={storeUrl}
                    onClose={() => setPrinting(false)}
                />
            )}
        </div>
    );
}
