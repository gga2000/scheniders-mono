"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { ANGLES, placeWords, SCENES_TO_PICK, WORDS_MAX, type PhotoLook } from "@/lib/product-photos/looks";
import { formatIQD } from "@/lib/utils";
import { BottomSheet } from "./bottom-sheet";
import { lookPicture } from "./look-picture";

interface AddLookSheetProps {
    offer: PhotoEditOffer;
    /** The set has a photo of another side: only then can its back be made. */
    hasSide: boolean;
    busy: boolean;
    onMake: (look: PhotoLook, words: string | null) => Promise<void>;
    onClose: () => void;
}

/** One more photo for the set: a place, an angle, or a place in the merchant's own words. A tap makes it. */
export function AddLookSheet({ offer, hasSide, busy, onMake, onClose }: AddLookSheetProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [text, setText] = useState("");
    const [making, setMaking] = useState<PhotoLook | null>(null);
    const words = placeWords.safeParse(text);

    const make = (look: PhotoLook, own: string | null = null) => {
        setMaking(look);
        void onMake(look, own).finally(() => setMaking(null));
    };
    const choices = (looks: readonly Exclude<PhotoLook, "words">[]) => (
        <ul className="grid grid-cols-3 gap-2.5">
            {looks.map((look) => (
                <li key={look}>
                    <button type="button" disabled={busy} onClick={() => make(look)} className="block w-full space-y-1.5 text-center disabled:opacity-60">
                        <span className="relative block overflow-hidden rounded-2xl">
                            <Image src={lookPicture(look)} alt="" width={240} height={240} unoptimized className="aspect-square w-full object-cover" />
                            {making === look && (
                                <span className="absolute inset-0 grid place-items-center bg-[#1d1715]/50 text-white">
                                    <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
                                </span>
                            )}
                        </span>
                        <span className="block text-sm font-medium text-foreground">{t(`photos.look.${look}`)}</span>
                    </button>
                </li>
            ))}
        </ul>
    );

    return (
        <div dir={dir} className="fixed inset-0 z-[60] mb-0">
            <BottomSheet
                title={t("photos.set.add")}
                intro={
                    <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">
                        {offer.lookFeeIqd === 0 ? t("photos.pro.cost.none") : offer.freeLeft > 0 ? t("photos.pro.free", { count: offer.freeLeft }) : offer.packLeft > 0 ? t("photos.pack.left", { count: offer.packLeft }) : t("photos.set.each", { fee: formatIQD(offer.lookFeeIqd) })}
                    </p>
                }
                closeLabel={t("photos.pro.close")}
                onClose={onClose}
                tall
                testId="add-look"
            >
                <section className="space-y-2.5">
                    <h3 className="text-base font-bold">{t("photos.set.scenes")}</h3>
                    {choices(SCENES_TO_PICK)}
                </section>
                <form
                    className="space-y-2.5 rounded-3xl bg-[var(--card-bg)] p-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (words.success) make("words", words.data);
                    }}
                >
                    <label htmlFor="own-place" className="block text-base font-bold">{t("photos.set.words")}</label>
                    <textarea
                        id="own-place"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        maxLength={WORDS_MAX}
                        rows={2}
                        dir="auto"
                        placeholder={t("photos.set.wordsHint")}
                        className="block w-full resize-none rounded-2xl border border-foreground/20 bg-[var(--background)] px-4 py-3 text-base leading-relaxed text-foreground outline-none! placeholder:text-[var(--foreground-muted)] focus:border-foreground/50"
                    />
                    <button type="submit" disabled={busy || !words.success} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-base font-bold text-background disabled:opacity-50">
                        {making === "words" && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                        {t("photos.set.wordsDo")}
                    </button>
                </form>
                <section className="space-y-2.5">
                    <h3 className="text-base font-bold">{t("photos.set.angles")}</h3>
                    {choices(ANGLES.filter((angle) => angle !== "back" || hasSide))}
                    {!hasSide && <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.set.backNeeds")}</p>}
                </section>
            </BottomSheet>
        </div>
    );
}
