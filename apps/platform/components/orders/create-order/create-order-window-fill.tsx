"use client";

import { Check, ImageIcon, Layers, Loader2, Lock, Mic, Square, X } from "lucide-react";
import { formatVoiceLength } from "@/lib/support/voice";
import { VOICE_ORDER_MAX_SECONDS } from "@/lib/voice/voice-order-limits";
import { cn } from "@/lib/utils";
import { allowanceFull, allowanceNear, usePlanAllowance } from "@/hooks/use-plan-allowance";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { PlanTabLock } from "@/components/plans/plan-gate";
import type { CreateOrderModel } from "./use-create-order-model";

const FILL_BTN = "flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed px-3 text-[13px] font-semibold transition-colors";
const IDLE = "border-violet-300 bg-violet-50/70 text-violet-700 hover:bg-violet-100/70 dark:border-violet-400/40 dark:bg-violet-400/10 dark:text-violet-300";
/** Narrow windows (under ~1200 px) keep only the icons, and so does a header with both lists in it (drafts, baskets), so it stays on one line. */
const LABEL = "hidden min-[1200px]:inline group-has-[[data-drafts-menu]~[data-baskets-menu]]/head:hidden";
const DONE = "border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-400/60 dark:bg-violet-400/15 dark:text-violet-200";

/**
 * The ways to fill the order without typing, in the window's header: say the
 * order, or read a chat screenshot. Each shows what it is doing (listening
 * with the time, reading, filled). Then a small button to upload many orders
 * at once. On Start the photo reader counts down its 10 reads a month from
 * the 8th, and once they are used it opens the upgrade moment instead.
 * Uploading many orders at once is Team's (orders.bulk): on Start its button
 * carries the lock and opens Team's panel.
 */
export function CreateOrderWindowFill({ m }: { m: CreateOrderModel }) {
    const { t, isAnalyzingImage, uploadedImage, handleImageUpload, handleRemoveImage, isAnalyzingVoice, voiceFilled, voiceRecorder: recorder, setShowBulkUpload } = m;
    const reads = usePlanAllowance("screenshot_reads");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const bulk = usePlanFeature("orders.bulk");
    const readsUsed = allowanceFull(reads);
    const readsLeft = reads && allowanceNear(reads) ? reads.limit - reads.used : null;

    const voiceLabel = recorder.recording
        ? `${t("orders.create.win.listening")} ${formatVoiceLength(recorder.seconds)} / ${formatVoiceLength(VOICE_ORDER_MAX_SECONDS)}`
        : isAnalyzingVoice
            ? t("voice.order.reading")
            : t(voiceFilled ? "orders.create.win.voiceAgain" : "orders.create.win.voice");

    return (
        <div className="flex shrink-0 items-center gap-2" data-create-order-fill="">
            {/* The reader looks the input up by this id (use-create-order-model). */}
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" id="chat-image-upload" disabled={isAnalyzingImage} />
            {recorder.supported && (
                <div className="relative flex shrink-0">
                    <button
                        type="button"
                        onClick={() => (recorder.recording ? recorder.stop() : void recorder.start())}
                        disabled={isAnalyzingVoice}
                        aria-pressed={recorder.recording}
                        title={recorder.recording ? t("voice.order.listening") : t("voice.order.title")}
                        className={cn(
                            FILL_BTN,
                            recorder.recording
                                ? "border-red-400 bg-red-50 pr-10 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                                : isAnalyzingVoice ? cn(IDLE, "cursor-wait") : voiceFilled ? DONE : IDLE,
                        )}
                    >
                        {recorder.recording ? (
                            <Square className="h-3 w-3 shrink-0 fill-current motion-safe:animate-pulse" />
                        ) : isAnalyzingVoice ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                        ) : (
                            <span data-fill-origin="voice" className="flex shrink-0"><Mic className="h-4 w-4" /></span>
                        )}
                        <span className={cn("truncate tabular-nums", !recorder.recording && LABEL)}>{voiceLabel}</span>
                    </button>
                    {recorder.recording && (
                        <button
                            type="button"
                            onClick={recorder.cancel}
                            title={t("voice.order.cancel")}
                            aria-label={t("voice.order.cancel")}
                            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-red-600 transition-colors hover:bg-red-100"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
            )}
            {readsUsed && !uploadedImage ? (
                <button
                    type="button"
                    onClick={() => showUpgrade("orders.screenshots")}
                    title={t("gate.orders.screenshots.usedUp", { limit: reads?.limit ?? 0 })}
                    data-testid="photo-reads-used"
                    className={cn(FILL_BTN, IDLE)}
                >
                    <ImageIcon className="h-4 w-4 shrink-0" />
                    <span className={cn("truncate", LABEL)}>{t("orders.create.win.image")}</span>
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
            ) : (
                <label
                    htmlFor="chat-image-upload"
                    title={readsLeft !== null ? t("gate.orders.screenshots.left", { count: readsLeft, limit: reads?.limit ?? 0 }) : t("orders.create.uploadChatHint")}
                    className={cn(FILL_BTN, isAnalyzingImage ? cn(IDLE, "cursor-wait") : uploadedImage ? DONE : cn(IDLE, "cursor-pointer"))}
                >
                    {isAnalyzingImage ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : uploadedImage ? (
                        <span data-fill-origin="image" className="relative shrink-0">
                            <img src={uploadedImage} alt="" className="h-6 w-6 rounded-md border border-violet-300 object-cover" />
                            <button
                                type="button"
                                onClick={(e) => { e.preventDefault(); handleRemoveImage(); }}
                                aria-label={t("orders.create.win.removeImage")}
                                className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white"
                            >
                                <X className="h-2.5 w-2.5" />
                            </button>
                        </span>
                    ) : (
                        <ImageIcon className="h-4 w-4 shrink-0" />
                    )}
                    <span className={cn("truncate", LABEL)}>{t(isAnalyzingImage ? "orders.create.analyzing" : uploadedImage ? "orders.create.win.imageDone" : "orders.create.win.image")}</span>
                    {uploadedImage && !isAnalyzingImage && <Check className="h-4 w-4 shrink-0" />}
                    {readsLeft !== null && !uploadedImage && !isAnalyzingImage && (
                        <span data-testid="photo-reads-left" className="rounded-full bg-violet-200/70 px-1.5 text-[11px] font-bold tabular-nums dark:bg-violet-400/20">
                            {readsLeft}
                        </span>
                    )}
                </label>
            )}

            <button
                type="button"
                onClick={() => (bulk.allowed ? setShowBulkUpload(true) : showUpgrade("orders.bulk"))}
                title={t("orders.create.bulkUpload")}
                aria-label={t("orders.create.bulkUpload")}
                data-testid="bulk-upload-open"
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-violet-700 transition-colors hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-400/10"
            >
                <Layers className="h-4 w-4" />
                <PlanTabLock feature="orders.bulk" className="absolute -right-1 -top-1 size-3.5" />
            </button>
        </div>
    );
}
