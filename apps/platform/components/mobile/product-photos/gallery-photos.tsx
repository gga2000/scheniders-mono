"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { PhotoPreviews, type PreviewPhoto } from "./photo-previews";
import { ShelfList } from "./shelf-list";

interface GalleryPhotosProps {
    photos: readonly PreviewPhoto[];
    preparing: boolean;
    products: readonly ShelfProduct[];
    onAdd: (files: File[]) => void;
    onRemove: (id: string) => void;
    onSave: (productId: string) => Promise<void>;
    onBack: () => void;
}

/** Photos the merchant already had: picked here, or sent with the phone's Share button. Then: which product? */
export function GalleryPhotos({ photos, preparing, products, onAdd, onRemove, onSave, onBack }: GalleryPhotosProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [chosen, setChosen] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const picker = useRef<HTMLInputElement>(null);
    const Back = language === "ar" ? ArrowRight : ArrowLeft;

    const save = async () => {
        if (!chosen || saving) return;
        setSaving(true);
        await onSave(chosen);
        setSaving(false);
    };

    return (
        <div dir={dir} data-testid="gallery-photos" className="mx-auto min-h-dvh max-w-xl space-y-5 px-4 pb-32 pt-3">
            <header className="flex items-center gap-2">
                <button type="button" onClick={onBack} aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </button>
                <h1 className="text-2xl font-bold text-foreground">{t("photos.add.title")}</h1>
            </header>

            <div className="space-y-3">
                <PhotoPreviews photos={photos} removeKey="photos.add.remove" onRemove={onRemove} className="grid grid-cols-4 gap-2" />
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

            <ShelfList products={products} chosen={chosen} onPick={(p) => setChosen(p.id)} />

            <div className="fixed inset-x-0 bottom-0 z-10 mb-0 border-t border-[var(--card-border)] bg-[var(--background)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
                <button
                    type="button"
                    onClick={() => void save()}
                    disabled={!chosen || photos.length === 0 || preparing || saving}
                    className="mx-auto flex h-14 w-full max-w-xl items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white active:scale-[0.99] disabled:bg-foreground/15 disabled:text-foreground/50"
                >
                    {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                    {t("photos.add.save", { count: Math.max(1, photos.length) })}
                </button>
            </div>
        </div>
    );
}
