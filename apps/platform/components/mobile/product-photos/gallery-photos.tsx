"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Loader2, WandSparkles } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Switch } from "@scheniders/ui/switch";
import { usePhotoBackground } from "@/hooks/use-photo-background";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoBackground } from "@/lib/product-photos/edits";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { BackgroundPicker } from "./background-picker";
import { FlawNote } from "./flaw-note";
import { PhotoPreviews, type PreviewPhoto } from "./photo-previews";
import { ProCost } from "./pro-cost";
import { SetFooter } from "./set-footer";
import { ShelfList } from "./shelf-list";

interface GalleryPhotosProps {
    photos: readonly PreviewPhoto[];
    preparing: boolean;
    products: readonly ShelfProduct[];
    /** Its product was chosen before the photos. */
    startWith: string | null;
    /** Null where professional photos are not offered. */
    edits: PhotoEdits | null;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    onAdd: (files: File[]) => void;
    onRemove: (id: string) => void;
    /** With a background, a professional one is made of each. */
    onSave: (productId: string, background: PhotoBackground | null) => Promise<void>;
    onBack: () => void;
}

/** Photos the merchant already had: picked here, or sent with the phone's Share button. Then: which product? */
export function GalleryPhotos({ photos, preparing, products, startWith, edits, open, onAdd, onRemove, onSave, onBack }: GalleryPhotosProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [chosen, setChosen] = useState(startWith);
    // The one chosen beforehand is in sight, however long the list.
    const list = useMemo(() => [...products].sort((a, b) => Number(b.id === startWith) - Number(a.id === startWith)), [products, startWith]);
    const [saving, setSaving] = useState(false);
    const [pro, setPro] = useState(false);
    const [background, setBackground] = usePhotoBackground(edits?.offer.shopLook);
    const flaw = photos.find((photo) => photo.flaw)?.flaw;
    const picker = useRef<HTMLInputElement>(null);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const save = async () => {
        if (!chosen || saving) return;
        setSaving(true);
        await onSave(chosen, pro && edits ? background : null);
        setSaving(false);
    };

    return (
        <div dir={dir} data-testid="gallery-photos" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-32 pt-3 md:min-h-0 md:pb-6">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <h1 className="text-2xl font-bold text-foreground">{t("photos.add.title")}</h1>
            </header>

            <div className="space-y-3">
                <PhotoPreviews photos={pro ? photos.map((photo) => ({ ...photo, pro: { background } })) : photos} removeKey="photos.add.remove" onRemove={onRemove} className="grid grid-cols-4 gap-2" />
                {flaw && <FlawNote flaw={flaw} />}
                {preparing && (
                    <p role="status" className="flex items-center gap-2 px-1 text-base text-[var(--foreground-muted)]">
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                        {t("photos.add.preparing")}
                    </p>
                )}
                <button type="button" onClick={() => picker.current?.click()} className="flex h-12 items-center gap-2 rounded-2xl border border-dashed border-foreground/25 px-4 text-base font-semibold text-foreground active:bg-foreground/5">
                    <ImagePlus className="h-5 w-5" aria-hidden />
                    {t("photos.add.more")}
                </button>
                <input
                    ref={picker}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                        onAdd(Array.from(e.currentTarget.files ?? []));
                        e.currentTarget.value = "";
                    }}
                />
            </div>

            {edits && (
                <section data-testid="gallery-pro" className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-4">
                    <label className="flex min-h-11 items-center gap-3">
                        <WandSparkles className="h-6 w-6 shrink-0 text-foreground" aria-hidden />
                        <span className="min-w-0 flex-1">
                            <b className="block text-base text-foreground">{t("photos.pro.make")}</b>
                            <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">
                                <ProCost offer={edits.offer} count={Math.max(1, photos.length)} open={open} />
                            </span>
                        </span>
                        {/* The knob slides to the right in every language. */}
                        <Switch dir="ltr" checked={pro} onCheckedChange={setPro} className="data-[state=checked]:bg-[#d91f36]" />
                    </label>
                    {pro && <BackgroundPicker value={background} onChange={setBackground} />}
                </section>
            )}

            <ShelfList products={list} chosen={chosen} onPick={(p) => setChosen(p.id)} />

            <SetFooter>
                <button
                    type="button"
                    onClick={() => void save()}
                    disabled={!chosen || photos.length === 0 || preparing || saving}
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white active:scale-[0.99] disabled:bg-foreground/15 disabled:text-foreground/50"
                >
                    {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                    {t("photos.add.save", { count: Math.max(1, photos.length) })}
                </button>
            </SetFooter>
        </div>
    );
}
