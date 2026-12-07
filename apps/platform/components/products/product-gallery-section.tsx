"use client";

import { useState, useRef } from "react";
import { Plus, X, GripVertical, Loader2, Type } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { supabase } from "@/lib/supabase";
import {
    useProductImagesQuery,
    useAddProductImageMutation,
    useUpdateProductImageMutation,
    useDeleteProductImageMutation,
    useReorderProductImagesMutation,
    useProductGalleryUrlsQuery,
    useRemoveProductGalleryUrlMutation,
    ProductImage
} from "@/hooks/use-product-images-query";
import { useLanguage, useTextDir } from "@/hooks/use-language";

interface ProductGallerySectionProps {
    productId?: string;
    /**
     * The editor's first screen: a strip of square thumbnails under the main
     * photo, actions on hover. The description field (no shop has used it, Dec
     * 2026) opens from a thumbnail instead of sitting under every photo.
     */
    compact?: boolean;
}

export function ProductGallerySection({ productId, compact = false }: ProductGallerySectionProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [altFor, setAltFor] = useState<string | null>(null);
    const { data: images = [], isLoading } = useProductImagesQuery(productId);
    const { data: galleryUrls = [] } = useProductGalleryUrlsQuery(productId);
    const addImageMutation = useAddProductImageMutation();
    const updateImageMutation = useUpdateProductImageMutation();
    const deleteImageMutation = useDeleteProductImageMutation();
    const reorderMutation = useReorderProductImagesMutation();
    const removeGalleryUrlMutation = useRemoveProductGalleryUrlMutation();

    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const oldIndex = images.findIndex((img) => img.id === active.id);
            const newIndex = images.findIndex((img) => img.id === over.id);
            const newOrderArray = arrayMove(images, oldIndex, newIndex);
            
            const updates = newOrderArray.map((img, index) => ({
                id: img.id,
                display_order: index,
            }));
            
            if (productId) {
                 reorderMutation.mutate(
                     { productId, items: updates },
                     { onError: () => toast.error(t("products.ed.gallery.saveFailed")) },
                 );
            }
        }
    };

    const uploadFile = async (file: File) => {
        if (!productId) {
            toast.error(t("products.ed.gallery.saveFirst"));
            return;
        }
        if (!file.type.startsWith("image/")) {
            toast.error(t("products.ed.gallery.onlyImages"));
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error(t("products.ed.gallery.tooBig"));
            return;
        }

        setUploading(true);
        try {
            const fileExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
            const fileName = `gallery/${productId}/${Date.now()}.${fileExt}`;

            const { error: uploadError } = await supabase.storage
                .from("product-images")
                .upload(fileName, file, {
                    cacheControl: "3600",
                    upsert: true,
                });

            if (uploadError) {
                toast.error(t("products.ed.gallery.uploadFailed"), uploadError.message);
                throw uploadError;
            }

            const { data: urlData } = supabase.storage
                .from("product-images")
                .getPublicUrl(fileName);

            await addImageMutation.mutateAsync({
                product_id: productId,
                image_url: urlData.publicUrl,
                alt_text: "",
                display_order: images.length,
            });
            toast.success(t("products.ed.gallery.added"));
        } catch (err) {
            console.error("Failed to upload gallery image", err);
            const e = err as { message?: string; code?: string; details?: string; hint?: string };
            const message = e?.message || e?.details || e?.hint || JSON.stringify(err);
            toast.error(t("products.ed.gallery.addFailed"), e?.code ? `[${e.code}] ${message}` : message);
        } finally {
            setUploading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            uploadFile(e.target.files[0]);
        }
    };

    if (!productId) {
        return (
            <div className="space-y-4">
                <h3 className="text-sm font-semibold text-muted uppercase tracking-wider">{t("products.ed.gallery.title")}</h3>
                <div className="p-6 bg-[var(--background)] rounded-xl border border-dashed border-[var(--card-border)] text-center">
                    <p className="text-muted text-sm">{t("products.ed.gallery.saveFirstShort")}</p>
                </div>
            </div>
        );
    }

    const saveAlt = (image: ProductImage, alt: string) => {
        if (alt === (image.alt_text ?? "")) return;
        updateImageMutation.mutate(
            { id: image.id, data: { alt_text: alt } },
            { onError: () => toast.error(t("products.ed.gallery.saveFailed")) },
        );
    };
    const deleteImage = (image: ProductImage) =>
        deleteImageMutation.mutate(
            { id: image.id, imageUrl: image.image_url },
            {
                onSuccess: () => toast.success(t("products.ed.gallery.removed")),
                onError: () => toast.error(t("products.ed.gallery.removeFailed")),
            },
        );
    const removeImported = (url: string) =>
        removeGalleryUrlMutation.mutate(
            { productId, url },
            {
                onSuccess: () => toast.success(t("products.ed.gallery.removed")),
                onError: (err) => {
                    console.error("Failed to remove imported photo", err);
                    toast.error(t("products.ed.gallery.removeFailed"));
                },
            },
        );

    if (compact) {
        const altImage = images.find((img) => img.id === altFor);
        return (
            <div className="space-y-3">
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                {isLoading ? (
                    <div className="grid grid-cols-6 gap-2.5">
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="aspect-square rounded-xl bg-[var(--card-border)]/60 animate-pulse" />
                        ))}
                    </div>
                ) : (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                        <SortableContext items={images.map((img) => img.id)} strategy={rectSortingStrategy}>
                            <div className="grid grid-cols-6 gap-2.5">
                                {images.map((image) => (
                                    <SortableImageItem
                                        key={image.id}
                                        image={image}
                                        compact
                                        altOpen={altFor === image.id}
                                        onAlt={() => setAltFor(altFor === image.id ? null : image.id)}
                                        onUpdate={(alt) => saveAlt(image, alt)}
                                        onDelete={() => deleteImage(image)}
                                    />
                                ))}
                                {galleryUrls.map((url, i) => (
                                    <div key={`${i}-${url}`} className="group relative aspect-square rounded-xl overflow-hidden bg-[var(--card-border)]/40">
                                        <img src={url} alt={t("products.ed.gallery.importedAlt")} loading="lazy" className="w-full h-full object-cover" />
                                        <button
                                            type="button"
                                            onClick={() => removeImported(url)}
                                            disabled={removeGalleryUrlMutation.isPending}
                                            aria-label={t("products.ed.photo.remove")}
                                            className="absolute top-1 right-1 w-6 h-6 inline-flex items-center justify-center rounded-full bg-black/55 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity disabled:opacity-50"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploading}
                                    aria-label={t("products.ed.gallery.add")}
                                    title={t("products.ed.gallery.add")}
                                    className="aspect-square rounded-xl border-[1.5px] border-dashed border-[var(--card-border)] text-muted hover:border-[var(--foreground-muted)] hover:text-foreground flex items-center justify-center transition-colors disabled:opacity-50"
                                >
                                    {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
                                </button>
                            </div>
                        </SortableContext>
                    </DndContext>
                )}
                {altImage && (
                    <div dir={textDir} className="space-y-1.5">
                        <label htmlFor="gallery-alt" className="block text-[13px] font-medium text-muted">
                            {t("products.ed.gallery.altEdit")}
                            <span className="font-normal">{" · "}{t("products.ed.gallery.altHint")}</span>
                        </label>
                        <input
                            id="gallery-alt"
                            key={altImage.id}
                            type="text"
                            dir="auto"
                            autoFocus
                            defaultValue={altImage.alt_text || ""}
                            onBlur={(e) => saveAlt(altImage, e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    saveAlt(altImage, e.currentTarget.value);
                                    setAltFor(null);
                                }
                                if (e.key === "Escape") setAltFor(null);
                            }}
                            className="w-full h-10 px-3.5 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
                        />
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-muted uppercase tracking-wider">{t("products.ed.gallery.title")}</h3>
                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="flex items-center gap-2 px-3 py-1.5 bg-[var(--background)] border border-[var(--card-border)] text-foreground rounded-lg text-sm font-medium hover:bg-[var(--card-border)] transition-colors disabled:opacity-50"
                >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    {t("products.ed.gallery.add")}
                </button>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                />
            </div>

            {isLoading ? (
                 <div className="flex justify-center p-8">
                     <Loader2 className="w-6 h-6 text-muted animate-spin" />
                 </div>
            ) : images.length === 0 ? (
                <div className="p-6 bg-[var(--background)] rounded-xl border border-dashed border-[var(--card-border)] text-center">
                    <p className="text-muted text-sm">{t("products.ed.gallery.empty")}</p>
                </div>
            ) : (
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                >
                    <SortableContext items={images.map((img) => img.id)} strategy={rectSortingStrategy}>
                        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-3">
                            {images.map((image) => (
                                <SortableImageItem 
                                    key={image.id} 
                                    image={image} 
                                    onUpdate={(alt) => updateImageMutation.mutate(
                                        { id: image.id, data: { alt_text: alt } },
                                        { onError: () => toast.error(t("products.ed.gallery.saveFailed")) },
                                    )}
                                    onDelete={() => deleteImageMutation.mutate(
                                        { id: image.id, imageUrl: image.image_url },
                                        {
                                            onSuccess: () => toast.success(t("products.ed.gallery.removed")),
                                            onError: () => toast.error(t("products.ed.gallery.removeFailed")),
                                        },
                                    )}
                                />
                            ))}
                        </div>
                    </SortableContext>
                </DndContext>
            )}

            {/* Imported gallery (products.gallery_urls) — photos migrated with
                the product (old-site catalog). They render in the storefront
                gallery after the managed images above. External URLs we don't
                host, so removal only edits the list — no storage delete. */}
            {galleryUrls.length > 0 && (
                <div className="space-y-3">
                    <div className="flex items-center gap-2">
                        <h4 className="text-xs font-semibold text-muted uppercase tracking-wider">{t("products.ed.gallery.imported")}</h4>
                        <span className="text-xs text-muted">({galleryUrls.length})</span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-3">
                        {galleryUrls.map((url, i) => (
                            <div
                                key={`${i}-${url}`}
                                className="group relative p-2 bg-[var(--background)] rounded-xl border border-[var(--card-border)]"
                            >
                                <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-muted/20">
                                    <img
                                        src={url}
                                        alt={t("products.ed.gallery.importedAlt")}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                    />
                                    <div className="absolute inset-x-0 top-0 p-2 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-b from-black/50 to-transparent">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!productId) return;
                                                removeGalleryUrlMutation.mutate(
                                                    { productId, url },
                                                    {
                                                        onSuccess: () => toast.success(t("products.ed.gallery.removed")),
                                                        onError: (err) => {
                                                            console.error("Failed to remove imported photo", err);
                                                            toast.error(t("products.ed.gallery.removeFailed"));
                                                        },
                                                    },
                                                );
                                            }}
                                            disabled={removeGalleryUrlMutation.isPending}
                                            className="p-1.5 text-rose-300 hover:bg-rose-500/20 hover:text-rose-100 rounded-lg backdrop-blur-sm transition-colors disabled:opacity-50"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function SortableImageItem({
    image,
    onUpdate,
    onDelete,
    compact = false,
    altOpen = false,
    onAlt,
}: {
    image: ProductImage;
    onUpdate: (alt: string) => void;
    onDelete: () => void;
    /** A bare square thumbnail; the description opens from it (onAlt). */
    compact?: boolean;
    altOpen?: boolean;
    onAlt?: () => void;
}) {
    const { t } = useLanguage();
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: image.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : 1,
    };

    if (compact) {
        return (
            <div
                ref={setNodeRef}
                style={style}
                className={`group relative aspect-square rounded-xl overflow-hidden bg-[var(--card-border)]/40 ${isDragging ? "shadow-lg scale-105" : ""} ${altOpen ? "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--background)]" : ""} transition-all`}
            >
                <img src={image.image_url} alt={image.alt_text || t("products.ed.gallery.galleryAlt")} className="w-full h-full object-cover" />
                <div className="absolute inset-0 flex items-start justify-between p-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity bg-gradient-to-b from-black/45 to-transparent">
                    <button
                        {...attributes}
                        {...listeners}
                        type="button"
                        aria-label={t("products.ed.gallery.reorder")}
                        className="w-6 h-6 inline-flex items-center justify-center rounded-full text-white hover:bg-white/20 cursor-grab active:cursor-grabbing"
                    >
                        <GripVertical className="w-3.5 h-3.5" />
                    </button>
                    <span className="flex gap-0.5">
                        <button
                            type="button"
                            onClick={onAlt}
                            aria-label={t("products.ed.gallery.altEdit")}
                            aria-expanded={altOpen}
                            className="w-6 h-6 inline-flex items-center justify-center rounded-full text-white hover:bg-white/20"
                        >
                            <Type className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={onDelete}
                            aria-label={t("products.ed.photo.remove")}
                            className="w-6 h-6 inline-flex items-center justify-center rounded-full text-white hover:bg-white/20"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`group relative p-2 bg-[var(--background)] rounded-xl border ${isDragging ? 'border-[var(--pastel-yellow)] shadow-lg scale-105' : 'border-[var(--card-border)]'} transition-all`}
        >
            <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-muted/20 mb-2">
                <img
                    src={image.image_url}
                    alt={image.alt_text || t("products.ed.gallery.galleryAlt")}
                    className="w-full h-full object-cover"
                />
                
                {/* Overlay actions */}
                <div className="absolute inset-x-0 top-0 p-2 flex justify-between opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-b from-black/50 to-transparent">
                     <button
                        {...attributes}
                        {...listeners}
                        type="button"
                        className="p-1.5 text-white hover:bg-white/20 rounded-lg cursor-grab active:cursor-grabbing backdrop-blur-sm"
                    >
                        <GripVertical className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        onClick={onDelete}
                        className="p-1.5 text-rose-300 hover:bg-rose-500/20 hover:text-rose-100 rounded-lg backdrop-blur-sm transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>
            <input
                type="text"
                placeholder={t("products.ed.gallery.alt")}
                defaultValue={image.alt_text || ""}
                onBlur={(e) => onUpdate(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        onUpdate(e.currentTarget.value);
                        e.currentTarget.blur();
                    }
                }}
                className="w-full px-2 py-1.5 text-xs bg-[var(--background)] border border-transparent hover:border-[var(--card-border)] focus:border-[var(--pastel-yellow)] rounded text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none transition-all"
            />
        </div>
    );
}
