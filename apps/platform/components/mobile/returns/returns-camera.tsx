"use client";

import { Flashlight, RotateCw, X } from "lucide-react";
import { useRef } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { BigSwitch } from "@/components/mobile/shell/big-switch";
import { INK_ROUND } from "@/components/mobile/shell/ink-head";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useContinuousScanner } from "@/hooks/use-continuous-scanner";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { extractScannedOrderId } from "@/lib/scan-utils";
import { cn } from "@/lib/utils";

/** The camera reads the same label on every frame: one parcel is one scan. */
const SAME_LABEL_MS = 4_000;

interface ReturnsCameraProps {
    /** The order number on the label. */
    onScan: (orderNumber: string) => void;
    onClose: () => void;
    /** What became of the last parcel. */
    says: string | null;
    /** The parcel looked at last: its label may still be before the camera, and must not open it again. */
    seen: string | null;
    /** Every parcel scanned goes straight back on the shelf. */
    fast: boolean;
    onFast: (on: boolean) => void;
}

/** The phone's own camera over the returns page, reading one parcel's label after another. */
export function ReturnsCamera({ onScan, onClose, says, seen, fast, onFast }: ReturnsCameraProps) {
    const { t } = useLanguage();
    const last = useRef<{ number: string; at: number } | null>(seen === null ? null : { number: seen, at: Infinity });
    const { videoRef, status, errorType, retry, torchSupported, torchOn, toggleTorch } = useContinuousScanner({
        onScan: (raw) => {
            const number = extractScannedOrderId(raw);
            if (!number) return;
            const before = last.current;
            last.current = { number, at: Date.now() };
            if (before?.number === number && Date.now() - before.at < SAME_LABEL_MS) return;
            onScan(number);
        },
    });
    const problem = status !== "error" ? null : t(
        errorType === "permission-denied" ? "scanner.blockedHint"
        : errorType === "no-camera" ? "scanner.noCamera"
        : errorType === "camera-in-use" ? "scanner.inUseHint"
        : "intake.phone.cameraFailed",
    );

    return (
        <div dir={useTextDir()} role="dialog" aria-modal="true" aria-label={t("phone.returns.scan")} data-testid="returns-camera" className={cn(balooArabic.variable, "fixed inset-0 z-[70] flex flex-col bg-black text-white")}>
            <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" autoPlay playsInline muted aria-hidden="true" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
                <div className="aspect-[1.5] w-[78%] max-w-80 rounded-[28px] shadow-[0_0_0_100vmax_rgba(0,0,0,0.5)] ring-4 ring-[#ffd29a]" />
            </div>
            <div className="relative flex items-center gap-2 px-4 pt-[max(16px,env(safe-area-inset-top))]">
                <h2 className={cn(PHONE_DISPLAY, "min-w-0 flex-1 text-[22px] font-bold leading-tight")}>{t("phone.returns.scan")}</h2>
                {torchSupported && (
                    <button type="button" onClick={toggleTorch} aria-pressed={torchOn} aria-label={t("intake.phone.torch")} className={cn(INK_ROUND, torchOn && "bg-[#ffd29a] text-[#1d1715]")}><Flashlight aria-hidden="true" /></button>
                )}
                <button type="button" onClick={onClose} aria-label={t("common.close")} className={INK_ROUND}><X aria-hidden="true" /></button>
            </div>
            <div className="relative mt-auto rounded-t-[28px] px-5 pt-5 text-center" style={{ background: PHONE_LOOK.ink, paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
                {problem ? (
                    <div role="alert" className="space-y-4">
                        <p className="text-[17px] font-bold leading-relaxed">{problem}</p>
                        <button type="button" onClick={retry} className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[20px] bg-white text-[17px] font-extrabold text-[#1d1715]"><RotateCw className="h-5 w-5" aria-hidden="true" />{t("scanner.tryAgain")}</button>
                    </div>
                ) : (
                    <p role="status" className="min-h-7 text-[18px] font-bold leading-relaxed">{status !== "active" ? t("intake.phone.starting") : says ?? t("phone.returns.point")}</p>
                )}
                <div className="mt-3 flex items-center gap-3 border-t border-white/15 pt-1 text-start">
                    <span className="min-w-0 flex-1 text-[16px] font-bold">{t("returnsPage.fast")}<span className="block text-[14px] font-medium text-white/70">{t("phone.returns.fastSays")}</span></span>
                    <BigSwitch label={t("returnsPage.fast")} on={fast} onFlip={onFast} />
                </div>
            </div>
        </div>
    );
}
