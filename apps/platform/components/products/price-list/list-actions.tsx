"use client";

import { useState } from "react";
import { ImageDown, Link2, Loader2, MessageCircle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";

const QUIET =
    "inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 text-sm font-semibold text-foreground transition-colors hover:border-foreground/40 disabled:opacity-45 disabled:hover:border-[var(--card-border)]";

interface ListActionsProps {
    /** How many pictures the list makes; 0 when nothing is on it. */
    pictures: number;
    /** Nothing on the list, or no link yet and not this person's to make. */
    disabled: boolean;
    onDownload: () => Promise<void>;
    onCopyLink: () => void;
    onWhatsApp: () => void;
}

/** The three ways out: the picture, the link, and straight to a chat. */
export function ListActions({ pictures, disabled, onDownload, onCopyLink, onWhatsApp }: ListActionsProps) {
    const { t } = useLanguage();
    const [making, setMaking] = useState(false);
    const download = async () => {
        setMaking(true);
        try {
            await onDownload();
        } finally {
            setMaking(false);
        }
    };
    const DownloadIcon = making ? Loader2 : ImageDown;
    return (
        <>
            <button type="button" className={QUIET} disabled={disabled || making || pictures === 0} onClick={() => void download()}>
                <DownloadIcon className={making ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />
                {pictures > 1 ? t("priceList.downloadMany", { count: pictures }) : t("priceList.download")}
            </button>
            <button type="button" className={QUIET} disabled={disabled} onClick={onCopyLink}>
                <Link2 className="h-4 w-4" aria-hidden />
                {t("priceList.copyLink")}
            </button>
            <button
                type="button"
                disabled={disabled}
                onClick={onWhatsApp}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#17803f] px-5 text-sm font-bold text-white transition-colors hover:bg-[#126b34] disabled:opacity-45"
            >
                <MessageCircle className="h-[18px] w-[18px]" aria-hidden />
                {t("priceList.whatsapp")}
            </button>
        </>
    );
}
