"use client";

import { useRef, useState } from "react";
import { Camera, Check, ClipboardPaste, Loader2, Mic, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useReadList } from "@/hooks/use-read-list";
import { toast } from "@/hooks/use-toast";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";
import { formatVoiceLength } from "@/lib/support/voice";
import { LIST_MAX_CHARS, LIST_MAX_SECONDS, type HeardList } from "@/lib/wholesale/heard-list";
import { cn } from "@/lib/utils";
import { DISPLAY, FIELD, FILL_BUTTON, MAIN_BUTTON } from "../../look";

const STRIP = "flex min-h-[60px] items-center gap-3 rounded-[18px] px-4";
const WAY = "inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-[18px] bg-[#f1ebdf] px-3 text-base font-bold text-foreground hover:bg-[#e7decf] max-md:flex-col max-md:gap-1 max-md:py-2 max-md:text-sm dark:bg-white/[0.08] dark:hover:bg-white/[0.14]";

/** The copied text, or "" when nothing is copied or the browser keeps it to itself. */
async function copiedText(): Promise<string> {
    try {
        return (await navigator.clipboard.readText()).trim();
    } catch {
        // Refused or unsupported: the merchant pastes into the box instead.
        return "";
    }
}

/** The list without typing: say it, photograph the page, or paste the shop's message. One strip, and it says what it is doing. */
export function ListFill({ onHeard }: { onHeard: (heard: HeardList, photo: Blob | null) => void }) {
    const { t } = useLanguage();
    const { reading, read } = useReadList(onHeard);
    const [pasting, setPasting] = useState(false);
    const [typed, setTyped] = useState("");
    const camera = useRef<HTMLInputElement>(null);
    const recorder = useVoiceRecorder({
        maxSeconds: LIST_MAX_SECONDS,
        onDone: (clip) => void read({ kind: "voice", clip }),
        onFailure: (failure) => toast.error(t(failure === "blocked" ? "voice.blocked" : "voice.failed")),
    });

    const readText = (text: string) => {
        const message = text.trim();
        if (!message) return;
        if (message.length > LIST_MAX_CHARS) return toast.warning(t("wholesale.read.tooLong"));
        setPasting(false);
        setTyped("");
        void read({ kind: "message", text: message });
    };
    const paste = async () => {
        const text = await copiedText();
        if (text) readText(text);
        else setPasting(true);
    };

    if (reading) {
        return (
            <p role="status" className={cn(STRIP, "bg-[#1d1715] dark:bg-[#2b221d] font-bold text-white")}>
                <Loader2 className="size-5 shrink-0 text-[#ffd29a] motion-safe:animate-spin" aria-hidden="true" />{t(`wholesale.read.reading.${reading}`)}
            </p>
        );
    }
    if (recorder.recording) {
        return (
            <div className={cn(STRIP, "bg-[#1d1715] dark:bg-[#2b221d] pr-2 text-white max-md:flex-wrap max-md:py-2")}>
                <span className="size-3 shrink-0 rounded-full bg-[#ff5a6b] motion-safe:animate-attention" aria-hidden="true" />
                <span className={cn("text-xl font-bold tabular-nums", DISPLAY)}>{formatVoiceLength(recorder.seconds)}</span>
                <span className="min-w-0 flex-1 truncate font-semibold text-white/80">{t("wholesale.read.listening")}</span>
                <button type="button" onClick={recorder.cancel} aria-label={t("wholesale.read.cancel")} className="grid size-11 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/10"><X className="size-5" aria-hidden="true" /></button>
                <button type="button" onClick={recorder.stop} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[14px] bg-[#ffd29a] px-5 text-base font-bold text-[#1d1715] hover:bg-[#ffdcb0]"><Check className="size-5" aria-hidden="true" />{t("wholesale.read.done")}</button>
            </div>
        );
    }
    if (pasting) {
        return (
            <div className="grid gap-2.5 rounded-[18px] bg-[#f1ebdf] p-3 dark:bg-white/[0.06]">
                <label htmlFor="wholesale-paste" className="text-[15px] font-bold text-foreground">{t("wholesale.read.pasteHere")}</label>
                <textarea
                    id="wholesale-paste" dir="auto" rows={4} autoFocus value={typed} onChange={(e) => setTyped(e.target.value)}
                    onPaste={(e) => {
                        const text = e.clipboardData.getData("text").trim();
                        if (!text || typed.trim()) return;
                        e.preventDefault();
                        readText(text);
                    }}
                    className={cn(FIELD, "resize-none py-3")}
                />
                <div className="flex justify-end gap-2.5">
                    <button type="button" onClick={() => setPasting(false)} className={FILL_BUTTON}>{t("common.cancel")}</button>
                    <button type="button" disabled={!typed.trim()} onClick={() => readText(typed)} className={MAIN_BUTTON}>{t("wholesale.read.readIt")}</button>
                </div>
            </div>
        );
    }
    return (
        <div className={cn("grid gap-2.5", recorder.supported ? "grid-cols-3" : "grid-cols-2")}>
            {recorder.supported && <button type="button" onClick={() => void recorder.start()} className={WAY}><Mic className="size-5" aria-hidden="true" />{t("wholesale.read.say")}</button>}
            <button type="button" onClick={() => camera.current?.click()} className={WAY}><Camera className="size-5" aria-hidden="true" />{t("wholesale.read.photo")}</button>
            <input
                ref={camera} type="file" accept="image/*" className="hidden" aria-label={t("wholesale.read.photo")}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void read({ kind: "photo", file });
                }}
            />
            <button type="button" onClick={() => void paste()} className={WAY}><ClipboardPaste className="size-5" aria-hidden="true" />{t("wholesale.read.paste")}</button>
        </div>
    );
}
