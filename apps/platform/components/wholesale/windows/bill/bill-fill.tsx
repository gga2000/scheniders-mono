"use client";

import { useRef } from "react";
import { Loader2, ScanText } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useReadBill } from "@/hooks/use-read-bill";
import type { HeardBill } from "@/lib/wholesale/heard-bill";
import { cn } from "@/lib/utils";

const STRIP = "inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-[18px] px-5 text-base font-bold";

/** The supplier's paper instead of typing: a photo of it, or the PDF as it came. */
export function BillFill({ onHeard, className }: { onHeard: (heard: HeardBill, paper: { kind: "photo" | "pdf"; file: Blob }) => void; className?: string }) {
    const { t } = useLanguage();
    const { reading, read } = useReadBill(onHeard);
    const file = useRef<HTMLInputElement>(null);
    if (reading) return <p role="status" className={cn(STRIP, "bg-[#1d1715] text-white dark:bg-[#2b221d]", className)}><Loader2 className="size-5 shrink-0 text-[#ffd29a] motion-safe:animate-spin" aria-hidden="true" />{t("wholesale.readBill.reading")}</p>;
    return (
        <>
            <button type="button" onClick={() => file.current?.click()} className={cn(STRIP, "bg-[#1d1715] text-white hover:bg-[#3a322c] dark:bg-[#ffd29a] dark:text-[#1d1715] dark:hover:bg-[#ffdcb0]", className)}><ScanText className="size-5 shrink-0" aria-hidden="true" />{t("wholesale.readBill.pick")}</button>
            <input
                ref={file} type="file" accept="image/*,application/pdf" className="hidden" aria-label={t("wholesale.readBill.pick")}
                onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (picked) read(picked);
                }}
            />
        </>
    );
}
