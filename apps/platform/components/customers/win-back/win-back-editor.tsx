"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { WIN_BACK_PLACEHOLDERS, WIN_BACK_STOP_LINE } from "@/lib/win-back-message";
import { CARD, DISPLAY } from "./win-back-look";

const WORDS: Record<(typeof WIN_BACK_PLACEHOLDERS)[number], string> = {
    "{الاسم}": "winBack.edit.name",
    "{المنتج}": "winBack.edit.product",
    "{المدة}": "winBack.edit.time",
    "{المتجر}": "winBack.edit.store",
};
/** As the database allows it (win_back_wording.message). */
const MAX_LENGTH = 600;

/** The shop's own words for every customer's message. */
export function WinBackEditor({ start, own, saving, onSave, onClose }: {
    start: string;
    /** The shop has its own text now, so there is one to go back from. */
    own: boolean;
    saving: boolean;
    /** An empty text goes back to Fermi's. */
    onSave: (message: string) => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const [text, setText] = useState(start);
    const box = useRef<HTMLTextAreaElement>(null);

    const insert = (word: string) => {
        const at = box.current?.selectionStart ?? text.length;
        const end = box.current?.selectionEnd ?? at;
        const next = text.slice(0, at) + word + text.slice(end);
        if (next.length > MAX_LENGTH) return;
        setText(next);
        requestAnimationFrame(() => {
            box.current?.focus();
            box.current?.setSelectionRange(at + word.length, at + word.length);
        });
    };

    return (
        <section aria-label={t("winBack.edit.title")} className={cn(CARD, "flex min-h-0 flex-col gap-4 overflow-y-auto p-5")}>
            <div>
                <h2 className={cn("text-[27px] font-bold leading-9 text-foreground", DISPLAY)}>{t("winBack.edit.title")}</h2>
                <p className="text-[13px] text-muted">{t("winBack.edit.hint")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
                {WIN_BACK_PLACEHOLDERS.map((word) => (
                    <button key={word} type="button" onClick={() => insert(word)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-(--card-border) px-3.5 text-sm font-semibold text-foreground hover:bg-foreground/[0.05]">
                        <Plus className="h-4 w-4" aria-hidden="true" />{t(WORDS[word])}
                    </button>
                ))}
            </div>
            <div className="flex min-h-56 flex-1 flex-col rounded-[18px] bg-[#e9dfd0] p-5 dark:bg-white/[0.05]">
                <textarea
                    ref={box}
                    dir="rtl"
                    lang="ar"
                    value={text}
                    maxLength={MAX_LENGTH}
                    onChange={(e) => setText(e.target.value)}
                    aria-label={t("winBack.edit.title")}
                    className="min-h-40 flex-1 resize-none rounded-2xl rounded-br-md bg-[#dcf8c9] px-4 py-3 text-right text-base leading-[1.75] text-[#1d1715] outline-none focus-visible:ring-2 focus-visible:ring-[#1f7a4a]"
                />
                <p dir="rtl" lang="ar" className="mt-2 text-right text-[13px] text-[#4c443c] dark:text-white/70">{WIN_BACK_STOP_LINE}</p>
            </div>
            <p className="text-[13px] text-muted">{t("winBack.edit.stopLine")}</p>
            <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={saving || !text.trim()} onClick={() => onSave(text)} className="inline-flex min-h-12 items-center rounded-2xl bg-[#1f7a4a] px-6 font-bold text-white hover:bg-[#186239] disabled:opacity-50">{t("winBack.edit.save")}</button>
                <button type="button" onClick={onClose} className="inline-flex min-h-12 items-center rounded-2xl px-4 text-sm font-semibold text-foreground/80 hover:bg-foreground/[0.07]">{t("winBack.edit.cancel")}</button>
                {own && <button type="button" disabled={saving} onClick={() => onSave("")} className="ml-auto inline-flex min-h-12 items-center rounded-2xl px-4 text-sm font-semibold text-foreground/80 hover:bg-foreground/[0.07]">{t("winBack.edit.reset")}</button>}
            </div>
        </section>
    );
}
