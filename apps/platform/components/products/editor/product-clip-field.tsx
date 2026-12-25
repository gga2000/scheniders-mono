"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Loader2 } from "lucide-react";
import { CLIP_MAX_SECONDS, PRODUCT_CLIPS_BUCKET, type ProductClip } from "@scheniders/shared";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { ClipError, makeClip, uploadProductClip, videoSeconds, type ClipProblem } from "@/lib/product-clip";
import { supabase } from "@/lib/supabase";

/** A video this little over the limit is cut without asking which seconds. */
const NO_QUESTION_UNDER = CLIP_MAX_SECONDS + 1;

type Step =
    | { at: "idle" }
    | { at: "reading" }
    | { at: "pick"; file: File; url: string; length: number; start: number }
    | { at: "shrinking"; percent: number }
    | { at: "uploading" };

interface ProductClipFieldProps {
    value: ProductClip | null;
    onChange: (clip: ProductClip | null) => void;
}

const quiet = "rounded text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-foreground hover:underline";

/** The product's short clip, under its main photo: picked, made small on this device, and saved with «احفظ». */
export function ProductClipField({ value, onChange }: ProductClipFieldProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const [step, setStep] = useState<Step>({ at: "idle" });
    const [problem, setProblem] = useState<ClipProblem | "upload" | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const previewRef = useRef<HTMLVideoElement>(null);

    const pickedUrl = step.at === "pick" ? step.url : null;
    useEffect(() => {
        if (!pickedUrl) return;
        return () => URL.revokeObjectURL(pickedUrl);
    }, [pickedUrl]);

    const make = async (file: File, start: number) => {
        if (!tenantId) return;
        setStep({ at: "shrinking", percent: 0 });
        const clip = await makeClip(file, start, (done) => setStep({ at: "shrinking", percent: Math.round(done * 100) }));
        setStep({ at: "uploading" });
        onChange(await uploadProductClip(clip, tenantId));
        setStep({ at: "idle" });
    };

    const failed = (err: unknown) => {
        console.error("[product clip]", err);
        setProblem(err instanceof ClipError ? err.problem : "upload");
        setStep({ at: "idle" });
    };

    const take = async (file: File) => {
        setProblem(null);
        setStep({ at: "reading" });
        try {
            const length = await videoSeconds(file);
            if (length > NO_QUESTION_UNDER) {
                setStep({ at: "pick", file, url: URL.createObjectURL(file), length, start: 0 });
                return;
            }
            await make(file, 0);
        } catch (err) {
            failed(err);
        }
    };

    const working =
        step.at === "reading" ? t("productClip.reading")
        : step.at === "shrinking" ? t("productClip.shrinking").replace("{percent}", String(step.percent))
        : step.at === "uploading" ? t("productClip.uploading")
        : null;

    return (
        <div className="mt-3" data-clip-field>
            <input
                ref={inputRef}
                type="file"
                accept="video/*"
                className="hidden"
                aria-label={t("productClip.title")}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    // The same video can be picked again after it was taken out.
                    e.target.value = "";
                    if (file) void take(file);
                }}
            />

            {step.at === "pick" ? (
                <div className="space-y-3 rounded-2xl border border-[var(--card-border)] p-3">
                    <p className="text-sm font-medium text-foreground">{t("productClip.pick").replace("{seconds}", String(CLIP_MAX_SECONDS))}</p>
                    <video
                        ref={previewRef}
                        src={step.url}
                        muted
                        playsInline
                        autoPlay
                        className="aspect-square w-full rounded-xl bg-black object-cover"
                        // Plays only the chosen seconds, again and again.
                        onTimeUpdate={(e) => {
                            const v = e.currentTarget;
                            if (v.currentTime >= step.start + CLIP_MAX_SECONDS) v.currentTime = step.start;
                        }}
                        onEnded={(e) => {
                            e.currentTarget.currentTime = step.start;
                            void e.currentTarget.play();
                        }}
                    />
                    <input
                        type="range"
                        min={0}
                        max={step.length - CLIP_MAX_SECONDS}
                        step={0.1}
                        value={step.start}
                        aria-label={t("productClip.start")}
                        className="w-full accent-[var(--ink)]"
                        onChange={(e) => {
                            const start = Number(e.target.value);
                            setStep({ ...step, start });
                            if (previewRef.current) previewRef.current.currentTime = start;
                        }}
                    />
                    <div className="flex items-center justify-between gap-3">
                        <button type="button" className={quiet} onClick={() => setStep({ at: "idle" })}>
                            {t("productClip.cancel")}
                        </button>
                        <button
                            type="button"
                            className="h-9 rounded-xl bg-[var(--ink)] px-3 text-sm font-medium text-white transition-opacity hover:opacity-90"
                            onClick={() => void make(step.file, step.start).catch(failed)}
                        >
                            {t("productClip.use")}
                        </button>
                    </div>
                </div>
            ) : working ? (
                <div role="status" className="flex h-14 items-center gap-3 rounded-2xl border border-[var(--card-border)] px-3 text-sm text-foreground">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" />
                    {working}
                </div>
            ) : value ? (
                <div className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] p-2">
                    <video
                        key={value.path}
                        src={supabase.storage.from(PRODUCT_CLIPS_BUCKET).getPublicUrl(value.path).data.publicUrl}
                        muted
                        loop
                        playsInline
                        autoPlay
                        className="h-14 w-14 shrink-0 rounded-xl bg-[var(--background)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                            {t("productClip.title")} · {t("productClip.length").replace("{seconds}", String(Math.round(value.seconds)))}
                        </p>
                        <div className="mt-1 flex gap-3">
                            <button type="button" className={quiet} onClick={() => inputRef.current?.click()}>
                                {t("productClip.replace")}
                            </button>
                            <button type="button" className={quiet} onClick={() => onChange(null)}>
                                {t("productClip.remove")}
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[var(--card-border)] px-3 py-2.5 text-start transition-colors hover:border-[var(--ink)]"
                >
                    <Clapperboard className="h-5 w-5 shrink-0 text-muted" />
                    <span className="min-w-0">
                        <span className="block text-sm font-medium text-foreground">{t("productClip.add")}</span>
                        <span className="block text-xs text-muted">{t("productClip.addHint")}</span>
                    </span>
                </button>
            )}

            {problem && (
                <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-300">
                    {t(`productClip.error.${problem}`)}
                </p>
            )}
        </div>
    );
}
