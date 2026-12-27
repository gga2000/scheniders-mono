"use client";

import { ImageIcon, Loader2, Lock, Mic, X } from "lucide-react";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { allowanceFull, allowanceNear, usePlanAllowance } from "@/hooks/use-plan-allowance";
import { cn } from "@/lib/utils";
import { useUpgradeStore } from "@/store/use-upgrade-store";

const TILE = "flex h-[60px] min-w-0 flex-1 items-center gap-2.5 rounded-[20px] bg-white/12 ps-3 pe-3.5 text-start text-[16px] font-bold leading-tight text-white active:bg-white/20 disabled:opacity-70 max-[380px]:gap-2 max-[380px]:ps-2 max-[380px]:pe-2 max-[380px]:text-[15px]";
const ICON = "grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/12 [&_svg]:h-5 [&_svg]:w-5";

/**
 * The two ways to fill an order without typing, on the ink over the page: say
 * it, or give a photo of the chat. While it listens or reads, the dock says
 * so (new-order-dock.tsx); a tile keeps what was read in reach.
 */
export function NewOrderFill({ m }: { m: CreateOrderModel }) {
    const { t, voiceRecorder: recorder, isAnalyzingVoice, voiceFilled } = m;
    return (
        <div className="flex shrink-0 gap-2 px-3 pb-3 pt-0.5">
            {recorder.supported && (
                <button type="button" onClick={() => (recorder.recording ? recorder.stop() : void recorder.start())} disabled={isAnalyzingVoice} aria-pressed={recorder.recording} className={cn(TILE, recorder.recording && "bg-red-600 active:bg-red-600")} data-testid="phone-order-voice">
                    <span data-fill-origin="voice" className={cn(ICON, recorder.recording && "motion-safe:animate-pulse")}>{isAnalyzingVoice ? <Loader2 className="animate-spin" /> : <Mic />}</span>
                    <span className="min-w-0">{t(recorder.recording ? "orders.create.win.listening" : isAnalyzingVoice ? "voice.order.reading" : voiceFilled ? "orders.create.win.voiceAgain" : "orders.create.win.voice")}</span>
                </button>
            )}
            <PhotoTile m={m} />
        </div>
    );
}

/** A photo of the chat. On Start it counts down its reads of the month from near the end, and once they are used it opens the upgrade instead. */
function PhotoTile({ m }: { m: CreateOrderModel }) {
    const { t, isAnalyzingImage, uploadedImage, handleImageUpload, handleRemoveImage } = m;
    const reads = usePlanAllowance("screenshot_reads");
    const showUpgrade = useUpgradeStore((s) => s.show);

    if (allowanceFull(reads) && !uploadedImage) {
        return (
            <button type="button" onClick={() => showUpgrade("orders.screenshots")} className={TILE} data-testid="photo-reads-used">
                <span className={ICON}><ImageIcon /></span>
                <span className="min-w-0 flex-1">{t("phone.newOrder.chatPhoto")}</span>
                <Lock className="h-4 w-4 shrink-0 text-white/70" aria-label={t("gate.orders.screenshots.usedUp", { limit: reads?.limit ?? 0 })} />
            </button>
        );
    }
    const left = reads && allowanceNear(reads) && !uploadedImage && !isAnalyzingImage ? reads.limit - reads.used : null;
    return (
        <div className="relative flex min-w-0 flex-1">
            {/* The reader looks the input up by this id (use-create-order-model). */}
            <input type="file" accept="image/*" onChange={handleImageUpload} className="peer sr-only" id="chat-image-upload" disabled={isAnalyzingImage} />
            <label htmlFor="chat-image-upload" className={cn(TILE, uploadedImage && !isAnalyzingImage && "pe-11")}>
                <span data-fill-origin="image" className="shrink-0">
                    {uploadedImage
                        // eslint-disable-next-line @next/next/no-img-element -- a photo picked a moment ago, held in the page as a data address
                        ? <img src={uploadedImage} alt="" className={cn("h-10 w-10 rounded-[12px] object-cover", isAnalyzingImage && "animate-pulse")} />
                        : <span className={ICON}>{isAnalyzingImage ? <Loader2 className="animate-spin" /> : <ImageIcon />}</span>}
                </span>
                <span className="min-w-0 flex-1">
                    {t(isAnalyzingImage ? "orders.create.analyzing" : uploadedImage ? "orders.create.win.imageDone" : "phone.newOrder.chatPhoto")}
                    {left !== null && <span className="block text-[13px] font-medium text-white/75" data-testid="photo-reads-left">{t("gate.orders.screenshots.left", { count: left, limit: reads?.limit ?? 0 })}</span>}
                </span>
            </label>
            {uploadedImage && !isAnalyzingImage && (
                <button type="button" onClick={handleRemoveImage} aria-label={t("orders.create.win.removeImage")} className="absolute end-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-white active:bg-white/15">
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
