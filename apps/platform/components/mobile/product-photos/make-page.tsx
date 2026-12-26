"use client";

import { Camera, ImagePlus, Loader2, WandSparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import type { NewPhoto, PhotoEdits } from "@/hooks/use-photo-edits";
import { useProductImagesQuery } from "@/hooks/use-product-images-query";
import { toast } from "@/hooks/use-toast";
import { isAngle, placeWords, SET_LOOKS } from "@/lib/product-photos/looks";
import { checkPhotoAt } from "@/lib/product-photos/photo-check";
import type { SeasonNow } from "@/lib/product-photos/seasons";
import { BackgroundPicker } from "./background-picker";
import { BalanceChip } from "./balance-chip";
import { ExampleCorner } from "./example-corner";
import { FlawNote } from "./flaw-note";
import { MakeCost } from "./make-cost";
import { MakeExample } from "./make-example";
import { MakeLooks, type ToMake } from "./make-looks";
import { PhotosHeader } from "./photos-header";
import { SetFooter } from "./set-footer";
import { SidePhotos } from "./side-photos";
import { StudioFrame } from "./studio-frame";
import { WordsBox } from "./words-box";

interface MakePageProps {
    productId: string;
    name: string;
    /** The photo on the product now. */
    photo: string;
    edits: PhotoEdits;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    /** Its look stands among the first. */
    season: SeasonNow | null;
    /** It was asked for a moment ago: the page stays until that is answered. */
    onStarting: (starting: boolean) => void;
    /** They are being made: nothing is left to do here. */
    onStarted: () => void;
    /** Choose the look of the shop. */
    onLook: () => void;
    /** More photos of the merchant's own for this product, from this device. */
    onAdd: (files: File[]) => void;
    /** Take them with the camera. Null on a computer. */
    onShoot: (() => void) | null;
    onBack: () => void;
}

/** The studio: a product's own photo, large, the looks it can get, and one button (Ali's pick, 26 Dec 2026). */
export function MakePage({ productId, name, photo, edits, open, season, onStarting, onStarted, onLook, onAdd, onShoot, onBack }: MakePageProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { offer } = edits;
    // A photo that is professional already has its clean one.
    const [what, setWhat] = useState<ToMake>(photo.includes("/ai-") ? "auto" : "clean");
    const [text, setText] = useState("");
    const [background, setBackground] = usePhotoBackground(offer.shopLook);
    const [side, setSide] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    // The same sitting when the button is tapped again after a lost answer.
    const [setId] = useState(() => crypto.randomUUID());
    const picker = useRef<HTMLInputElement>(null);
    const { data: images } = useProductImagesQuery(productId);
    // Only the merchant's own can show the AI a side that is really there.
    const others = [...new Set(images?.map((image) => image.image_url))].filter((url) => url !== photo && !url.includes("/ai-"));
    const { data: flaw } = useQuery({ queryKey: ["photo-flaw", photo], queryFn: () => checkPhotoAt(photo), staleTime: Infinity });

    const words = placeWords.safeParse(text);
    const plain = what === "clean" || what === "set" || isAngle(what);
    const sided = what === "set" || (what !== "clean" && isAngle(what));

    const start = () => {
        if (what === "clean") return edits.start([{ productId, photo }], background);
        const looks = what === "set" ? SET_LOOKS : [what];
        return edits.startSet(
            looks.map((look): NewPhoto => ({
                productId,
                photoUrl: photo,
                background,
                look,
                setId,
                inSet: what === "set",
                ...(look === "words" && words.success ? { words: words.data } : {}),
                ...(sided && side && look !== "clean" ? { sideUrl: side } : {}),
            })),
        );
    };
    const make = async () => {
        setStarting(true);
        onStarting(true);
        try {
            const refusals = await start();
            const asked = what === "set" ? SET_LOOKS.length : 1;
            if (refusals.length > 0) toast.error(t("photos.pro.stayed", { count: refusals.length }), t(`photos.pro.refused.${refusals[0]}`));
            if (refusals.length < asked) {
                toast.success(t("photos.make.started"), t("photos.make.startedHow"));
                onStarted();
            }
        } catch (error) {
            console.error("[product-photos] photos not started", error);
            toast.error(t("photos.pro.notStarted"));
        } finally {
            setStarting(false);
            onStarting(false);
        }
    };

    const Add = onShoot ? Camera : ImagePlus;
    return (
        <div dir={dir} data-testid="photo-make" className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pb-44 pt-3 md:min-h-0 md:max-w-[1480px] md:pb-6 md:pt-4">
            <PhotosHeader title={name} onBack={onBack}>
                <BalanceChip edits={edits} />
            </PhotosHeader>
            <StudioFrame
                picture={
                    <>
                        <div className="relative overflow-hidden rounded-[28px] bg-foreground/8">
                            <ThumbImg src={photo} size={660} alt="" className="aspect-square w-full object-cover" />
                            <b className="absolute bottom-3.5 start-3.5 rounded-full bg-[#1d1715] px-3.5 py-1.5 text-[13.5px] text-white">{t("photos.compare.mine")}</b>
                            <button type="button" onClick={onShoot ?? (() => picker.current?.click())} aria-label={t("photos.next.photos", { name })} title={t("photos.add.more")} className="absolute end-3 top-3 grid h-12 w-12 place-items-center rounded-full bg-white text-[#1d1715] active:scale-95">
                                <Add className="h-5 w-5" aria-hidden />
                            </button>
                            <ExampleCorner key={what} label={t("photos.studio.example")} className="animate-fade-in">
                                <MakeExample what={what} words={text} background={background} look={offer.shopLook} />
                            </ExampleCorner>
                        </div>
                        <input
                            ref={picker}
                            type="file"
                            accept="image/*"
                            multiple
                            hidden
                            onChange={(event) => {
                                onAdd(Array.from(event.currentTarget.files ?? []));
                                event.currentTarget.value = "";
                            }}
                        />
                        {flaw && <FlawNote flaw={flaw} />}
                    </>
                }
            >
                <MakeLooks offer={offer} season={season} hasSide={others.length > 0} value={what} onChange={setWhat} />
                {what === "words" && <WordsBox id="own-place" label={t("photos.shopLook.write")} value={text} onChange={setText} />}
                {what === "auto" && (
                    <button type="button" onClick={onLook} className="flex h-11 items-center text-base font-bold text-foreground underline underline-offset-4">
                        {t(offer.shopLook ? "photos.shopLook.change" : "photos.shopLook.choose")}
                    </button>
                )}
                {plain && <BackgroundPicker value={background} onChange={setBackground} />}
                {sided && images && <SidePhotos photos={others} value={side} onChange={setSide} />}

                <SetFooter beside>
                    <button type="button" disabled={starting || (what === "words" && !words.success)} onClick={() => void make()} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-60">
                        {starting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                        {t(starting ? "photos.pro.starting" : what === "set" ? "photos.set.start" : what === "auto" ? "photos.studio.inLook" : "photos.pro.start.one")}
                    </button>
                    <MakeCost offer={offer} what={what} open={open} />
                </SetFooter>
            </StudioFrame>
        </div>
    );
}
