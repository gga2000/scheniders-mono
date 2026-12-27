"use client";

import { Loader2, PenLine, Shuffle } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import { placeWords, SCENES_TO_PICK, type Scene } from "@/lib/product-photos/looks";
import { seasonOf } from "@/lib/product-photos/seasons";
import { FIRST_SHOP_LOOK, shopStyle, type ShopLook } from "@/lib/product-photos/shop-look";
import { BackgroundPicker } from "./background-picker";
import { CleanExample } from "./clean-example";
import { ExampleCorner } from "./example-corner";
import { FeelPicker } from "./feel-picker";
import { LookFilm, LookFilms } from "./look-film";
import { lookPicture } from "./look-picture";
import { PhotosHeader } from "./photos-header";
import { PlacePicture } from "./place-picture";
import { SetFooter } from "./set-footer";
import { StudioFrame } from "./studio-frame";
import { WordsBox } from "./words-box";

/** Places for the whole year: a season's come and go by themselves. */
const ALL_YEAR = SCENES_TO_PICK.filter((scene) => seasonOf(scene) === null);

type Way = "auto" | "words" | "scene";

interface ShopLookPageProps {
    edits: PhotoEdits;
    onSaved: () => void;
    onBack: () => void;
}

/** The look of every new photo of the shop, chosen once: a background, how the photo is taken, and a place that is Fermi's idea, the merchant's words, or always one scene (Ali's vote, 25 Dec 2026). */
export function ShopLookPage({ edits: { offer, saveLook }, onSaved, onBack }: ShopLookPageProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const before = offer.shopLook ?? FIRST_SHOP_LOOK;
    const [background, setBackground] = useState(before.background);
    const [way, setWay] = useState<Way>(before.place === "auto" || before.place === "words" ? before.place : "scene");
    const [turn, setTurn] = useState(before.turn);
    const [text, setText] = useState(before.words ?? "");
    const [scene, setScene] = useState<Scene>(before.place === "auto" || before.place === "words" ? ALL_YEAR[0] : before.place);
    const [feel, setFeel] = useState(before.feel);
    const [saving, setSaving] = useState(false);

    const words = placeWords.safeParse(text);
    const style = shopStyle(tenantId ?? "", turn);
    const look: ShopLook = { background, turn, feel, place: way === "scene" ? scene : way, words: way === "words" ? (words.data ?? null) : null };
    const complete = way !== "words" || words.success;

    const save = async () => {
        setSaving(true);
        try {
            await saveLook(look);
            toast.success(t("photos.shopLook.saved"));
            onSaved();
        } catch (error) {
            console.error("[product-photos] shop look not saved", error);
            toast.error(t("photos.pro.noAnswer"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div dir={dir} data-testid="shop-look" className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pb-32 pt-3 md:min-h-0 md:max-w-[1480px] md:pb-6 md:pt-4">
            <PhotosHeader title={t("photos.shopLook.title")} under={t("photos.shopLook.intro")} onBack={onBack} />
            <StudioFrame
                picture={
                    <>
                        <div data-testid="look-preview">
                            <PlacePicture place={look.place} words={text.trim() || null} style={style} className="rounded-[28px]">
                                {way === "auto" && (
                                    <button type="button" onClick={() => setTurn((turn + 1) % 10_000)} className="absolute end-3 top-3 flex h-12 items-center gap-2 rounded-full bg-white px-5 text-base font-bold text-[#1d1715] active:scale-[0.98]">
                                        <Shuffle className="h-4 w-4" aria-hidden />
                                        {t("photos.shopLook.another")}
                                    </button>
                                )}
                                <ExampleCorner label={t("photos.look.clean")}>
                                    <CleanExample background={background} />
                                </ExampleCorner>
                            </PlacePicture>
                        </div>
                        {way === "auto" && (
                            <p aria-live="polite" className="px-1 text-sm leading-relaxed text-[var(--foreground-muted)]">
                                <b className="text-foreground">{t(`photos.shopLook.tone.${style.tone}`)}</b>
                                {t("photos.shopLook.comma")} {t(`photos.shopLook.surface.${style.surface}`)}
                                {t("photos.shopLook.comma")} {t(`photos.shopLook.light.${style.light}`)}. {t("photos.shopLook.own")}
                            </p>
                        )}
                    </>
                }
            >
                <FeelPicker value={feel} onChange={setFeel} />
                <section className="space-y-1.5">
                    <h2 className="text-base font-bold text-foreground">{t("photos.shopLook.where")}</h2>
                    <LookFilms label={t("photos.shopLook.where")}>
                        <LookFilm on={way === "auto"} onPick={() => setWay("auto")} label={t("photos.shopLook.way.auto")} name={t("photos.shopLook.way.auto")}>
                            <PlacePicture place="auto" words={null} style={style} small className="rounded-none" />
                        </LookFilm>
                        <LookFilm on={way === "words"} onPick={() => setWay("words")} label={t("photos.shopLook.way.words")} name={t("photos.shopLook.way.words")}>
                            <span className="grid h-full place-items-center bg-[#1d1715] text-white">
                                <PenLine className="h-7 w-7" aria-hidden />
                            </span>
                        </LookFilm>
                        {ALL_YEAR.map((one) => (
                            <LookFilm
                                key={one}
                                on={way === "scene" && one === scene}
                                onPick={() => {
                                    setWay("scene");
                                    setScene(one);
                                }}
                                label={t(`photos.look.${one}`)}
                                name={t(`photos.look.${one}`)}
                            >
                                <Image src={lookPicture(one)} alt="" width={200} height={200} unoptimized className="h-full w-full object-cover" />
                            </LookFilm>
                        ))}
                    </LookFilms>
                </section>
                {way === "words" && <WordsBox id="shop-place" label={t("photos.shopLook.write")} under={t("photos.shopLook.writeHow")} value={text} onChange={setText} />}
                <BackgroundPicker value={background} onChange={setBackground} />

                <SetFooter beside>
                    <button type="button" disabled={!complete || saving} onClick={() => void save()} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                        {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                        {t("photos.shopLook.save")}
                    </button>
                </SetFooter>
            </StudioFrame>
        </div>
    );
}
