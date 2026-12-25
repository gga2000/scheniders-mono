"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { drawWinStory, type StoryLook, type WinStory } from "@/lib/goals/draw-win-story";
import { cn } from "@/lib/utils";

const BUTTON =
    "inline-flex h-11 items-center justify-center gap-2 rounded-full text-[15px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36] disabled:opacity-60";

const picture = (canvas: HTMLCanvasElement): Promise<Blob> =>
    new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("the picture is empty"))), "image/png"));

/** One look of the story, ready to take: download it, or copy it to paste it somewhere. */
export function StoryCard({ look, story }: { look: StoryLook; story: Omit<WinStory, "family"> }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const canvas = useRef<HTMLCanvasElement>(null);
    const [ready, setReady] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const el = canvas.current;
        if (!el) return;
        let live = true;
        const family = getComputedStyle(el).fontFamily;
        const words = [story.shop, story.title, story.number, story.words, story.address].join("");
        // A canvas does not redraw itself when the face arrives. Without it the words come in the page's own.
        void Promise.resolve(document.fonts?.load(`800 100px ${family}`, words)).catch(() => undefined).then(() => {
            if (!live) return;
            drawWinStory(el, look, { ...story, family });
            setReady(true);
            setCopied(false);
        });
        return () => {
            live = false;
        };
    }, [look, story]);

    const failed = () => toast.error(t("firstDays.story.failed"));
    const download = () => {
        if (!canvas.current) return;
        picture(canvas.current).then((blob) => {
            const href = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = href;
            link.download = `story-${look}.png`;
            link.click();
            URL.revokeObjectURL(href);
        }, failed);
    };
    const copy = () => {
        if (!canvas.current) return;
        // The picture goes in as a promise: Safari allows copying only inside the press itself.
        navigator.clipboard.write([new ClipboardItem({ "image/png": picture(canvas.current) })]).then(() => setCopied(true), failed);
    };

    return (
        <div data-testid={`story-${look}`} className="grid gap-3">
            <canvas
                ref={canvas}
                role="img"
                aria-label={`${story.number} ${story.words}`}
                className={cn("aspect-[9/16] w-full rounded-[22px] bg-[var(--card-border)] shadow-[0_18px_44px_-20px_rgba(29,23,21,0.55)]", NUMBER_FACE)}
            />
            <div className="grid grid-cols-[1fr_auto] gap-2">
                <button type="button" onClick={download} disabled={!ready} data-testid={`story-${look}-get`} className={cn(BUTTON, "bg-[#d91f36] text-white hover:bg-[#c01a30]")}>
                    <Download className="size-4" aria-hidden="true" />
                    <span dir={dir}>{t("firstDays.story.get")}</span>
                </button>
                <button
                    type="button"
                    onClick={copy}
                    disabled={!ready}
                    title={t(copied ? "story.copied" : "story.copy")}
                    aria-label={t(copied ? "story.copied" : "story.copy")}
                    className={cn(BUTTON, "w-11 border border-[var(--card-border)] text-foreground hover:bg-[var(--background)]")}
                >
                    {copied ? <Check className="size-4 text-emerald-600" strokeWidth={3} aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                </button>
            </div>
        </div>
    );
}
