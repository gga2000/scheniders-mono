"use client";

import { Check, ImageIcon, Loader2, Mic, Package, Square, X } from "lucide-react";
import { formatVoiceLength } from "@/lib/support/voice";
import { VOICE_ORDER_MAX_SECONDS } from "@/lib/voice/voice-order-limits";
import { cn } from "@/lib/utils";
import type { CreateOrderModel } from "./use-create-order-model";

const FILL_BTN = "flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed px-3 text-[13px] font-semibold transition-colors";
const IDLE = "border-violet-300 bg-violet-50/70 text-violet-700 hover:bg-violet-100/70 dark:border-violet-400/40 dark:bg-violet-400/10 dark:text-violet-300";
const DONE = "border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-400/60 dark:bg-violet-400/15 dark:text-violet-200";

/**
 * The two ways to fill the order without typing, side by side above the
 * customer: read a chat screenshot, or say the order. Each shows what it is
 * doing (reading, listening with the time, filled). Under them, the way to
 * upload many orders at once.
 */
export function CreateOrderWindowFill({ m }: { m: CreateOrderModel }) {
    const { t, isAnalyzingImage, uploadedImage, handleImageUpload, handleRemoveImage, isAnalyzingVoice, voiceFilled, voiceRecorder: recorder, setShowBulkUpload } = m;

    const voiceLabel = recorder.recording
        ? `${t("orders.create.win.listening")} ${formatVoiceLength(recorder.seconds)} / ${formatVoiceLength(VOICE_ORDER_MAX_SECONDS)}`
        : isAnalyzingVoice
            ? t("voice.order.reading")
            : t(voiceFilled ? "orders.create.win.voiceAgain" : "orders.create.win.voice");

    return (
        <div className="flex shrink-0 flex-col gap-1.5" data-create-order-fill="">
            {/* The reader looks the input up by this id (use-create-order-model). */}
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" id="chat-image-upload" disabled={isAnalyzingImage} />
            <div className="flex gap-2">
                <label
                    htmlFor="chat-image-upload"
                    title={t("orders.create.uploadChatHint")}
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
                    <span className="truncate">{t(isAnalyzingImage ? "orders.create.analyzing" : uploadedImage ? "orders.create.win.imageDone" : "orders.create.win.image")}</span>
                    {uploadedImage && !isAnalyzingImage && <Check className="h-4 w-4 shrink-0" />}
                </label>

                {recorder.supported && (
                    <div className="relative flex min-w-0 flex-1">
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
                            <span className="truncate tabular-nums">{voiceLabel}</span>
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
            </div>
            <button
                type="button"
                onClick={() => setShowBulkUpload(true)}
                className="flex items-center gap-1 self-end text-[11.5px] font-medium text-violet-700 hover:underline dark:text-violet-300"
            >
                <Package className="h-3 w-3" />
                {t("orders.create.bulkUpload")}
            </button>
        </div>
    );
}
