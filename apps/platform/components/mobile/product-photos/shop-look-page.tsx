"use client";

import { ArrowLeft, ArrowRight, Check, Loader2, Shuffle } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import { placeWords, SCENES_TO_PICK, WORDS_MAX, type Scene } from "@/lib/product-photos/looks";
import { seasonOf } from "@/lib/product-photos/seasons";
import { FIRST_SHOP_LOOK, shopStyle, type ShopLook } from "@/lib/product-photos/shop-look";
import { cn } from "@/lib/utils";
import { BackgroundPicker } from "./background-picker";
import { lookPicture } from "./look-picture";
import { LookPreview } from "./look-preview";
import { SetFooter } from "./set-footer";

/** Places for the whole year: a season's come and go by themselves. */
const ALL_YEAR = SCENES_TO_PICK.filter((scene) => seasonOf(scene) === null);

type Way = "auto" | "words" | "scene";
const WAYS = ["auto", "words", "scene"] as const satisfies readonly Way[];

interface ShopLookPageProps {
    edits: PhotoEdits;
    onSaved: () => void;
    onBack: () => void;
}

/** The look of every new photo of the shop, chosen once: a background, and a place that is Fermi's idea, the merchant's words, or always one scene (Ali's vote, 25 Dec 2026). */
export function ShopLookPage({ edits: { offer, saveLook }, onSaved, onBack }: ShopLookPageProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const before = offer.shopLook ?? FIRST_SHOP_LOOK;
    const [background, setBackground] = useState(before.background);
    const [way, setWay] = useState<Way>(before.place === "auto" || before.place === "words" ? before.place : "scene");
    const [turn, setTurn] = useState(before.turn);
    const [text, setText] = useState(before.words ?? "");
    const [scene, setScene] = useState<Scene>(before.place === "auto" || before.place === "words" ? ALL_YEAR[0] : before.place);
    const [saving, setSaving] = useState(false);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const words = placeWords.safeParse(text);
    const style = shopStyle(tenantId ?? "", turn);
    const look: ShopLook = { background, turn, place: way === "scene" ? scene : way, words: way === "words" ? (words.data ?? null) : null };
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
        <div dir={dir} data-testid="shop-look" className="mx-auto min-h-dvh max-w-xl space-y-6 px-4 pb-36 pt-3 md:min-h-0 md:pb-6">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold leading-tight text-foreground">{t("photos.shopLook.title")}</h1>
                    <p className="text-sm text-[var(--foreground-muted)]">{t("photos.shopLook.intro")}</p>
                </div>
            </header>

            <LookPreview look={{ ...look, words: text.trim() || null }} style={style} />

            <section className="space-y-3">
                <h2 className="text-base font-bold text-foreground">{t("photos.shopLook.where")}</h2>
                <div role="radiogroup" aria-label={t("photos.shopLook.where")} className="grid grid-cols-3 gap-1.5 rounded-2xl bg-foreground/8 p-1.5">
                    {WAYS.map((one) => (
                        <button key={one} type="button" role="radio" aria-checked={one === way} onClick={() => setWay(one)} className={cn("min-h-12 rounded-xl px-1.5 text-sm font-bold leading-tight", one === way ? "bg-foreground text-background" : "text-foreground")}>
                            {t(`photos.shopLook.way.${one}`)}
                        </button>
                    ))}
                </div>

                {way === "auto" && (
                    <div className="flex items-center gap-3 rounded-3xl bg-[var(--card-bg)] p-4">
                        <p className="min-w-0 flex-1 space-y-0.5">
                            <b className="block text-base leading-snug text-foreground">{t(`photos.shopLook.tone.${style.tone}`)}</b>
                            <span className="block text-sm leading-relaxed text-foreground">
                                {t(`photos.shopLook.surface.${style.surface}`)}، {t(`photos.shopLook.light.${style.light}`)}
                            </span>
                            <span className="block text-[13px] leading-relaxed text-[var(--foreground-muted)]">{t("photos.shopLook.own")}</span>
                        </p>
                        <button type="button" onClick={() => setTurn((turn + 1) % 10_000)} className="flex min-h-12 shrink-0 items-center gap-2 rounded-2xl border border-foreground/20 px-4 text-sm font-bold text-foreground active:bg-foreground/5">
                            <Shuffle className="h-4 w-4" aria-hidden />
                            {t("photos.shopLook.another")}
                        </button>
                    </div>
                )}
                {way === "words" && (
                    <div className="space-y-2 rounded-3xl bg-[var(--card-bg)] p-4">
                        <label htmlFor="shop-place" className="block text-base font-bold text-foreground">{t("photos.shopLook.write")}</label>
                        <textarea
                            id="shop-place"
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            maxLength={WORDS_MAX}
                            rows={3}
                            dir="auto"
                            placeholder={t("photos.set.wordsHint")}
                            className="block w-full resize-none rounded-2xl border border-foreground/20 bg-[var(--background)] px-4 py-3 text-base leading-relaxed text-foreground outline-none! placeholder:text-[var(--foreground-muted)] focus:border-foreground/50"
                        />
                        <p className="text-[13px] leading-relaxed text-[var(--foreground-muted)]">{t("photos.shopLook.writeHow")}</p>
                    </div>
                )}
                {way === "scene" && (
                    <div role="radiogroup" aria-label={t("photos.shopLook.way.scene")} className="grid grid-cols-3 gap-2.5">
                        {ALL_YEAR.map((one) => {
                            const on = one === scene;
                            return (
                                <button key={one} type="button" role="radio" aria-checked={on} onClick={() => setScene(one)} className="space-y-1.5 text-center">
                                    <span className={cn("relative block overflow-hidden rounded-2xl", on && "ring-[3px] ring-[#d91f36]")}>
                                        <Image src={lookPicture(one)} alt="" width={240} height={240} unoptimized className="aspect-square w-full object-cover" />
                                        {on && (
                                            <span className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#d91f36] text-white">
                                                <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                                            </span>
                                        )}
                                    </span>
                                    <span className={cn("block text-sm text-foreground", on ? "font-bold" : "font-medium")}>{t(`photos.look.${one}`)}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>
            <BackgroundPicker value={background} onChange={setBackground} />

            <SetFooter>
                <button type="button" disabled={!complete || saving} onClick={() => void save()} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                    {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                    {t("photos.shopLook.save")}
                </button>
            </SetFooter>
        </div>
    );
}
