"use client";

import { ArrowUp, Camera, Clapperboard, Crop, Images, Loader2, MoveLeft, MoveRight, Plus, RefreshCw, RotateCcw, Trash2, WandSparkles } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { ImageEditorModal } from "@/components/products/editor/image-editor-modal";
import { ProductClipField } from "@/components/products/editor/product-clip-field";
import type { ProductEditorPageModel, SaveOutcome } from "@/components/products/editor/use-product-editor-page";
import { useLanguage } from "@/hooks/use-language";
import { useProductGalleryUrlsQuery, useProductImagesQuery, type ProductImage } from "@/hooks/use-product-images-query";
import { toast } from "@/hooks/use-toast";
import { photoReadyToUpload } from "@/lib/product-photos/ready-to-upload";
import { uploadProductImage } from "@/lib/upload-product-image";
import { cn } from "@/lib/utils";
import { EditSheet } from "./edit-sheet";
import { useLast } from "./use-last";

const isPhoto = (file: File) => file.type.startsWith("image/") || /\.hei[cf]$/i.test(file.name);

/** A photo of the product as the strip shows it, in the order the store does. */
type Shot =
    | { kind: "main"; key: string; src: string }
    | { kind: "saved"; key: string; src: string; image: ProductImage; url: string }
    | { kind: "imported"; key: string; src: string }
    | { kind: "added"; key: string; src: string };

const TILE = "relative shrink-0 snap-center overflow-hidden rounded-[28px] bg-white/10 active:scale-[0.985]";
const BIG = "h-[248px] w-[248px]";
const SIDE = "grid h-[248px] w-[104px] shrink-0 snap-center place-content-center justify-items-center gap-2 rounded-[28px] bg-white/12 px-2 text-center text-[14px] font-bold leading-snug text-white active:scale-[0.98] [&_svg]:h-6 [&_svg]:w-6";

interface ProductPhotosProps {
    p: ProductEditorPageModel;
    /** A save asked for by a photo action ended. */
    onSaved: (outcome: SaveOutcome) => void;
}

/**
 * The photos on the ink, swiped sideways, the store's first one first. A new
 * product starts with the camera. A tap on a photo says what can be done with
 * it. Every change waits for «احفظ».
 */
export function ProductPhotos({ p, onSaved }: ProductPhotosProps) {
    const { t, language } = useLanguage();
    const { formData, updateField, productId, readOnly, guideFocus, photos: { changes } } = p;
    const { data: saved = [] } = useProductImagesQuery(productId);
    const { data: imported = [] } = useProductGalleryUrlsQuery(productId);
    const camera = useRef<HTMLInputElement>(null);
    const album = useRef<HTMLInputElement>(null);
    const [picked, setPicked] = useState<string | null>(null);
    const [cropping, setCropping] = useState(false);
    const [clip, setClip] = useState(false);
    /** The main photo on its way up, shown from the phone. */
    const [going, setGoing] = useState<string | null>(null);
    useEffect(() => () => { if (going) URL.revokeObjectURL(going); }, [going]);

    const withGallery = !guideFocus && !formData.is_supply;
    const main = changes.swap?.rowUrl ?? formData.image_url;
    const setMain = (url: string) => {
        changes.cancelSwap();
        updateField("image_url", url);
    };

    /** The first becomes the main photo when there is none, or when it takes that one's place; the rest stand after it. */
    const take = async (files: File[], replaceMain: boolean) => {
        if (files.some((file) => !isPhoto(file))) toast.error(t("products.image.notImage"));
        const list = files.filter(isPhoto);
        const [first, ...rest] = replaceMain || !main ? list : [undefined, ...list];
        if (first) setGoing(URL.createObjectURL(first));
        // A phone's photo is often over the size the shop's storage takes, so each is made ready here.
        const ready = await Promise.allSettled([first, ...rest].map((file) => (file ? photoReadyToUpload(file) : Promise.resolve(null))));
        if (ready.some((one) => one.status === "rejected")) toast.error(t("products.image.unreadable"));
        const [mainFile, ...others] = ready.map((one) => (one.status === "fulfilled" ? one.value : null));
        const more = others.filter((file): file is File => file !== null);
        if (withGallery && more.length > 0) changes.add(more);
        if (mainFile) {
            try {
                setMain(await uploadProductImage(mainFile, productId));
            } catch (error) {
                console.error("[product-photos] main photo not uploaded", error);
                toast.error(t("products.image.uploadFailed"));
            }
        }
        setGoing(null);
    };
    const replacing = useRef(false);
    const open = (input: HTMLInputElement | null, replaceMain = false) => {
        replacing.current = replaceMain;
        input?.click();
    };
    const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        // The same photo can be picked again after it was taken out.
        event.target.value = "";
        if (files.length > 0) void take(files, replacing.current);
    };

    const arranged = changes.arrange(saved);
    const shots: Shot[] = [
        ...(main ? [{ kind: "main" as const, key: "main", src: main }] : []),
        ...(withGallery ? [
            ...arranged.map((image) => ({ kind: "saved" as const, key: image.id, src: image.image_url, image, url: saved.find((row) => row.id === image.id)?.image_url ?? image.image_url })),
            ...imported.map((url) => ({ kind: "imported" as const, key: url, src: url })),
            ...changes.added.map((one) => ({ kind: "added" as const, key: one.key, src: one.preview })),
        ] : []),
    ];
    const isOut = (shot: Shot) => (shot.kind === "saved" && changes.removed.has(shot.url)) || (shot.kind === "imported" && changes.removed.has(shot.src));
    // By its key: the shots themselves are made anew at every draw.
    const lastPicked = useLast(picked);
    const chosen = shots.find((shot) => shot.key === lastPicked);
    const at = chosen?.kind === "saved" ? arranged.findIndex((image) => image.id === chosen.key) : -1;
    const act = (run: () => void) => () => {
        setPicked(null);
        run();
    };
    const Earlier = language === "ar" ? MoveRight : MoveLeft;
    const Later = language === "ar" ? MoveLeft : MoveRight;

    return (
        <div data-guide="product-media" id="product-photo">
            <input ref={camera} type="file" accept="image/*" capture="environment" onChange={onFiles} className="hidden" data-testid="phone-product-camera" />
            <input ref={album} type="file" accept="image/*" multiple={withGallery} onChange={onFiles} className="hidden" data-testid="phone-product-album" />

            {!main && !going ? (
                !readOnly && (
                    <div className="space-y-2 px-4">
                        <button type="button" onClick={() => open(camera.current)} className="flex h-[168px] w-full flex-col items-center justify-center gap-3 rounded-[28px] text-white active:scale-[0.99]" style={{ background: PHONE_LOOK.red }}>
                            <Camera className="h-11 w-11" strokeWidth={1.8} aria-hidden="true" />
                            <span className={cn(PHONE_DISPLAY, "text-[24px] font-bold leading-none")}>{t("phone.product.takePhoto")}</span>
                        </button>
                        <button type="button" onClick={() => open(album.current)} className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-[20px] bg-white/12 text-[16px] font-bold text-white active:scale-[0.99]">
                            <Images className="h-5 w-5" aria-hidden="true" />{t("phone.product.fromAlbum")}
                        </button>
                    </div>
                )
            ) : (
                <ul className="scrollbar-hide flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain scroll-px-4 px-4">
                    {going && (
                        <li className={cn(TILE, BIG)}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- a picture from this phone */}
                            <img src={going} alt="" className="h-full w-full object-cover opacity-60" />
                            <span role="status" className="absolute inset-0 grid place-content-center justify-items-center gap-2 bg-black/30 text-[15px] font-bold text-white"><Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />{t("products.image.uploading")}</span>
                        </li>
                    )}
                    {shots.filter((shot) => !(going && shot.kind === "main")).map((shot, index) => {
                        const out = isOut(shot);
                        return (
                            <li key={shot.key} className="shrink-0 snap-center">
                                <button type="button" disabled={readOnly} onClick={() => setPicked(shot.key)} aria-label={t("productEditor.photo.place", { n: index + 1 })} className={cn(TILE, BIG, "block")}>
                                    <ThumbImg size={248} src={shot.src} alt="" className={cn("h-full w-full object-cover", out && "opacity-35 grayscale")} />
                                    {out && <span className="absolute inset-x-3 bottom-3 rounded-full bg-black/70 py-1.5 text-[14px] font-bold text-white">{t("phone.product.photoOut")}</span>}
                                    {shot.kind === "added" && <span className="absolute inset-x-3 bottom-3 rounded-full bg-black/70 py-1.5 text-[14px] font-bold text-white">{t(changes.saving ? "productEditor.photo.uploading" : "productEditor.photo.pending")}</span>}
                                </button>
                            </li>
                        );
                    })}
                    {withGallery && !readOnly && (
                        <li className="flex gap-2.5">
                            <button type="button" onClick={() => open(album.current)} className={SIDE}><Plus aria-hidden="true" />{t("products.ed.gallery.add")}</button>
                            {main && <button type="button" onClick={() => setClip(true)} className={SIDE}><Clapperboard aria-hidden="true" />{t("productEditor.field.clip")}</button>}
                        </li>
                    )}
                </ul>
            )}

            <PhoneActionSheet open={picked !== null} onClose={() => setPicked(null)} title={t("productEditor.photo.actions")} data-testid="phone-photo-actions">
                {chosen?.kind === "main" && (
                    <>
                        {p.photosOffered && productId && <PhoneActionRow icon={<WandSparkles />} tile="bg-[#ffd29a] text-[#1d1715]" label={t("photos.pro.make")} onClick={act(() => void p.makeProfessional().then(onSaved))} />}
                        <PhoneActionRow icon={<Camera />} label={t("phone.product.takePhoto")} onClick={act(() => open(camera.current, true))} />
                        <PhoneActionRow icon={<RefreshCw />} label={t("products.ed.photo.replace")} hint={t("phone.product.fromAlbum")} onClick={act(() => open(album.current, true))} />
                        {/* Cropping works on the saved main photo: not while another one waits to take its place. */}
                        {!changes.swap && <PhoneActionRow icon={<Crop />} label={t("products.ed.editImage")} onClick={act(() => setCropping(true))} />}
                        {changes.swap && <PhoneActionRow icon={<RotateCcw />} label={t("phone.product.mainBack")} onClick={act(changes.cancelSwap)} />}
                        <PhoneActionRow icon={<Trash2 />} label={t("products.ed.photo.remove")} danger onClick={act(() => setMain(""))} />
                    </>
                )}
                {(chosen?.kind === "saved" || chosen?.kind === "imported") && (isOut(chosen) ? (
                    <PhoneActionRow icon={<RotateCcw />} label={t("productEditor.photo.restore")} onClick={act(() => changes.restore(chosen.kind === "saved" ? chosen.url : chosen.src))} />
                ) : (
                    <>
                        {chosen.kind === "saved" && (
                            <>
                                {formData.image_url && <PhoneActionRow icon={<ArrowUp />} label={t("productEditor.photo.main")} onClick={act(() => changes.makeMain(chosen.image, formData.image_url))} />}
                                {at > 0 && <PhoneActionRow icon={<Earlier />} label={t("phone.product.photoEarlier")} onClick={act(() => changes.move(chosen.key, arranged[at - 1].id))} />}
                                {at < arranged.length - 1 && <PhoneActionRow icon={<Later />} label={t("phone.product.photoLater")} onClick={act(() => changes.move(chosen.key, arranged[at + 1].id))} />}
                            </>
                        )}
                        <PhoneActionRow icon={<Trash2 />} label={t("products.ed.photo.remove")} danger onClick={act(() => changes.remove(chosen.kind === "saved" ? { url: chosen.url, imageId: chosen.key } : { url: chosen.src }))} />
                    </>
                ))}
                {chosen?.kind === "added" && <PhoneActionRow icon={<Trash2 />} label={t("productEditor.photo.drop")} danger onClick={act(() => changes.drop(chosen.key))} />}
            </PhoneActionSheet>

            <EditSheet open={clip} onClose={() => setClip(false)} title={t("productClip.title")}>
                <ProductClipField value={formData.clip} onChange={(next) => updateField("clip", next)} />
            </EditSheet>

            {cropping && (
                <ImageEditorModal
                    onClose={() => setCropping(false)}
                    imageUrl={formData.image_url}
                    onSave={async (edited) => {
                        setMain(await uploadProductImage(edited, productId));
                        setCropping(false);
                    }}
                />
            )}
        </div>
    );
}
