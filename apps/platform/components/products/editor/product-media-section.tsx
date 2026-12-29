"use client";

import { useState } from "react";
import { Image as ImageIcon, Pencil, WandSparkles } from "lucide-react";
import { ProductImageUpload } from "../product-image-upload";
import { ProductGallerySection } from "../product-gallery-section";
import { ImageEditorModal } from "./image-editor-modal";
import { ProductClipField } from "./product-clip-field";
import { uploadProductImage } from "@/lib/upload-product-image";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoChanges } from "./use-photo-changes";

interface ProductMediaSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    productId?: string;
    /** The product card: no box or heading, the photo 260 px with the other photos in a column beside it. */
    bare?: boolean;
    /** False when only the main photo is asked for (the setup guide). */
    withGallery?: boolean;
    /** Gallery changes held until «احفظ» (see usePhotoChanges). */
    photoChanges?: PhotoChanges;
    /** Leads to where professional photos are made of the saved product's photo. Left out where they are not offered. */
    onProfessional?: () => void;
}

export function ProductMediaSection({ formData, updateField, productId, bare = false, withGallery = true, photoChanges, onProfessional }: ProductMediaSectionProps) {
    const [editorOpen, setEditorOpen] = useState(false);
    const { t } = useLanguage();
    // A swap waiting for «احفظ» shows its photo as the main one; any new main photo ends it.
    const swap = photoChanges?.swap ?? null;
    const setMain = (url: string) => {
        photoChanges?.cancelSwap();
        updateField("image_url", url);
    };

    const upload = (
        // The setup guide lights this field alone, not the whole box.
        <div data-guide="product-media">
            <ProductImageUpload
                value={swap?.rowUrl ?? formData.image_url}
                onChange={setMain}
                productId={productId}
                hero={bare}
                // Cropping works on the saved main photo: not while another one waits to take its place.
                onEdit={bare && formData.image_url && !swap ? () => setEditorOpen(true) : undefined}
                // Photos first: a shop picks all of a product's photos at once, the first is the main one.
                onMoreFiles={bare && withGallery && photoChanges && !formData.is_supply ? photoChanges.add : undefined}
            />
        </div>
    );
    const professional = onProfessional && productId && !formData.is_supply && formData.image_url && (
        <button
            type="button"
            onClick={onProfessional}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#ffd29a] text-[15px] font-bold text-[#1d1715] hover:bg-[#f8c684]"
        >
            <WandSparkles className="h-4 w-4" aria-hidden />
            {t("photos.pro.make")}
        </button>
    );
    // A clip plays over the photo, so the photo comes first; a supply never shows in the store.
    const clip = withGallery && !formData.is_supply && !!formData.image_url && (
        <ProductClipField value={formData.clip} onChange={(next) => updateField("clip", next)} />
    );
    // A new product gets the strip once its main photo is in: its photos wait for «احفظ» like the rest.
    const gallery = withGallery && !formData.is_supply && (!!productId || (bare && !!photoChanges && !!formData.image_url));

    return (
        <div className={bare ? "flex items-start gap-5" : "bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-5"}>
            {/* On the product card the photo speaks for itself: no heading, actions on the photo. */}
            {!bare && (
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                        <ImageIcon className="w-4 h-4" />
                        {t("products.ed.media")}
                    </h2>
                    {formData.image_url && (
                        <button
                            type="button"
                            onClick={() => setEditorOpen(true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] text-foreground rounded-lg text-sm font-medium hover:bg-[var(--background)] transition-colors"
                        >
                            <Pencil className="w-3.5 h-3.5" />
                            {t("products.ed.editImage")}
                        </button>
                    )}
                </div>
            )}

            {bare ? (
                <>
                    {/* The other photos stand in a column beside the main one (Ali, 7 Dec). */}
                    {gallery && (
                        <ProductGallerySection
                            productId={productId}
                            compact
                            changes={photoChanges}
                            // A swap waiting for «احفظ»: the small photo goes up, the main one takes its place.
                            onMakeMain={photoChanges && formData.image_url ? (image) => photoChanges.makeMain(image, formData.image_url) : undefined}
                        />
                    )}
                    <div className="w-[260px] shrink-0">
                        {upload}
                        {professional}
                        {clip}
                    </div>
                </>
            ) : (
                <>
                    {upload}
                    {professional}
                    {clip}
                    {gallery && productId && <ProductGallerySection productId={productId} />}
                </>
            )}

            {editorOpen && (
                <ImageEditorModal
                    onClose={() => setEditorOpen(false)}
                    imageUrl={formData.image_url}
                    onSave={async (edited) => {
                        setMain(await uploadProductImage(edited, productId));
                        setEditorOpen(false);
                    }}
                />
            )}
        </div>
    );
}
