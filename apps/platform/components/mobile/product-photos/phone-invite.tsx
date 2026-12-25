"use client";

import { Camera } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

async function drawCode(): Promise<string> {
    const { default: QRCode } = await import("qrcode");
    return QRCode.toDataURL(`${window.location.origin}/products/photos`, { margin: 0, width: 320, errorCorrectionLevel: "M", color: { dark: "#1d1715", light: "#ffffff" } });
}

/** Taking photos belongs to the phone: a code opens this page there. The computer's own camera stays possible, in second place (Ali, 25 Dec 2026). */
export function PhoneInvite({ onCamera }: { onCamera: () => void }) {
    const { t } = useLanguage();
    const { data: code } = useQuery({ queryKey: ["photos-phone-code"], queryFn: drawCode, staleTime: Infinity });
    return (
        <section data-testid="phone-invite" className="flex flex-col gap-4 rounded-[28px] bg-[#ffd29a] p-6 text-[#1d1715]">
            <div className="flex flex-1 items-center gap-5">
                <p className="min-w-0 flex-1 space-y-1.5">
                    <b className={cn(DISPLAY, "block text-2xl leading-tight")}>{t("photos.pc.phone")}</b>
                    <span className="block text-sm font-medium leading-relaxed">{t("photos.pc.phoneHow")}</span>
                </p>
                <span className="grid h-32 w-32 shrink-0 place-items-center rounded-2xl bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made on this page; next/image adds nothing here */}
                    {code && <img src={code} alt={t("photos.pc.code")} width={104} height={104} />}
                </span>
            </div>
            <button type="button" onClick={onCamera} className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-[#1d1715]/25 px-4 text-sm font-bold hover:bg-[#1d1715]/5">
                <Camera className="h-4 w-4" aria-hidden />
                {t("photos.pc.camera")}
            </button>
        </section>
    );
}
