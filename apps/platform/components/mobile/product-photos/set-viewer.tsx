"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoFix } from "@/lib/product-photos/edits";
import type { PhotoSet, SetPhoto } from "@/lib/product-photos/photo-sets";
import { cn } from "@/lib/utils";
import { CompareStage, type StagePicture } from "./compare-stage";
import { CompareThumbs } from "./compare-thumbs";
import { FixSheet } from "./fix-sheet";

const MINE = "mine";

interface SetViewerProps {
    set: PhotoSet;
    /** The photo it was opened with. */
    first: string;
    ticked: ReadonlySet<string>;
    busy: boolean;
    onTick: (id: string) => void;
    onAgain: (photo: SetPhoto, fix: PhotoFix | null) => void;
    onClose: () => void;
}

/** One photo of a set as large as the phone, to hold its label against the merchant's own. */
export function SetViewer({ set, first, ticked, busy, onTick, onAgain, onClose }: SetViewerProps) {
    const { t } = useLanguage();
    const [shown, setShown] = useState(first);
    const [last, setLast] = useState(first);
    const [wrong, setWrong] = useState(false);
    const nameOf = ({ look, words }: SetPhoto) => words ?? t(`photos.look.${look}`);
    const photo = set.photos.find(({ id }) => id === last);
    if (!photo?.url) return null;
    const on = ticked.has(photo.id);
    // The two that are compared: more of them would only be loaded in full for nothing.
    const pictures: StagePicture[] = [
        { id: MINE, url: set.original, label: t("photos.compare.mine"), isNew: false },
        { id: photo.id, url: photo.url, label: nameOf(photo), isNew: true },
    ];
    const ready = set.photos.flatMap((one): StagePicture[] => (one.url ? [{ id: one.id, url: one.url, label: nameOf(one), isNew: true }] : []));

    return (
        <div role="dialog" aria-modal="true" aria-label={nameOf(photo)} data-testid="set-viewer" className="fixed inset-0 z-[60] mb-0 flex animate-fade-in flex-col bg-[var(--background)] text-foreground">
            <header className="flex items-center gap-3 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
                <button type="button" onClick={onClose} aria-label={t("photos.pro.close")} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-foreground/8">
                    <X className="h-5 w-5" aria-hidden />
                </button>
                <h2 className="min-w-0 flex-1 truncate text-center text-lg font-bold">{nameOf(photo)}</h2>
                <span className="w-12 shrink-0" />
            </header>
            <div className="grid min-h-0 flex-1 place-items-center px-4 [container-type:size]">
                <CompareStage key={photo.id} pictures={pictures} shown={shown} entering={false} onEntered={() => undefined} making={false} />
            </div>
            <div className="overflow-x-auto px-4 pb-1 pt-3 scrollbar-hide [&>div]:min-w-max [&_button]:w-[68px]">
                <CompareThumbs
                    pictures={[pictures[0], ...ready]}
                    shown={shown}
                    making={false}
                    disabled={false}
                    onShow={(id) => {
                        if (!id) return;
                        setShown(id);
                        if (id !== MINE) setLast(id);
                    }}
                />
            </div>
            <footer className="mx-auto w-full max-w-xl space-y-2.5 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-2 text-center">
                <p className="text-sm leading-relaxed text-foreground">{t("photos.compare.check")}</p>
                <button type="button" aria-pressed={on} onClick={() => onTick(photo.id)} className={cn("flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold", on ? "bg-foreground/8 text-foreground" : "bg-[#d91f36] text-white")}>
                    {on && <Check className="h-5 w-5 text-[#d91f36]" strokeWidth={3} aria-hidden />}
                    {t(on ? "photos.set.chosen" : "photos.set.choose")}
                </button>
                <button type="button" disabled={busy} onClick={() => setWrong(true)} className="h-12 w-full rounded-2xl border border-foreground/20 text-base font-bold text-foreground active:bg-foreground/5 disabled:opacity-50">
                    {t("photos.set.again")}
                </button>
            </footer>
            {wrong && <FixSheet photo={{ ...photo, url: photo.url }} original={set.original} busy={busy} onMake={(fix) => onAgain(photo, fix)} onClose={() => setWrong(false)} />}
        </div>
    );
}
