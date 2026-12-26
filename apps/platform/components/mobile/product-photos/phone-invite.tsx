"use client";

import { Camera, Smartphone } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { BottomSheet } from "./bottom-sheet";

async function drawCode(): Promise<string> {
    const { default: QRCode } = await import("qrcode");
    return QRCode.toDataURL(`${window.location.origin}/products/photos`, { margin: 0, width: 440, errorCorrectionLevel: "M", color: { dark: "#1d1715", light: "#ffffff" } });
}

/** Taking photos belongs to the phone: a code opens this page there. The computer's own camera stays possible, in second place (Ali, 25 Dec 2026). */
export function PhoneInvite({ onCamera }: { onCamera: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const { data: code } = useQuery({ queryKey: ["photos-phone-code"], queryFn: drawCode, staleTime: Infinity, enabled: open });
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className="flex h-11 items-center gap-2 rounded-full bg-[var(--card-bg)] px-4 text-[15px] font-bold text-foreground hover:bg-foreground/8">
                <Smartphone className="h-[18px] w-[18px]" aria-hidden />
                {t("photos.pc.fromPhone")}
            </button>
            {open && (
                <div dir={dir} className="fixed inset-0 z-[60] mb-0">
                    <BottomSheet
                        title={t("photos.pc.phone")}
                        intro={<p className="text-base leading-relaxed text-[var(--foreground-muted)]">{t("photos.pc.phoneHow")}</p>}
                        closeLabel={t("photos.pro.close")}
                        onClose={() => setOpen(false)}
                        testId="phone-invite"
                    >
                        <div className="mx-auto grid h-64 w-64 place-items-center rounded-[28px] bg-white">
                            {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made on this page; next/image adds nothing here */}
                            {code && <img src={code} alt={t("photos.pc.code")} width={212} height={212} />}
                        </div>
                        <button type="button" onClick={onCamera} className="mx-auto flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-base font-bold text-foreground hover:bg-foreground/5">
                            <Camera className="h-5 w-5" aria-hidden />
                            {t("photos.pc.camera")}
                        </button>
                    </BottomSheet>
                </div>
            )}
        </>
    );
}
