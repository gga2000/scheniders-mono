"use client";

import { useState, useRef, useEffect } from "react";
import { Plus, X, GripVertical, Loader2, RotateCcw, ChevronDown, ChevronUp, MoreHorizontal, ArrowUp } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { toast } from "@/hooks/use-toast";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  type Announcements,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { supabase } from "@/lib/supabase";
import { menuItemClass } from "./editor/product-editor-menu";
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
import type { PhotoChanges } from "./editor/use-photo-changes";

interface ProductGallerySectionProps {
    productId?: string;
    /**
     * The editor's product card: a column of small square thumbnails beside
     * the main photo, dragged to reorder, actions on hover. The description field (no shop has used it, Dec
     * 2026) opens from a thumbnail instead of sitting under every photo.
     */
    compact?: boolean;
    /**
     * The editor's save bar keeps every photo change until «احفظ» (added, taken out, moved, described,
     * made main): a taken-out photo stays in its place, greyed, with its own undo. Without it each writes at once.
     */
    changes?: PhotoChanges;
    /** Swaps a saved photo with the main one (shown only while there is a main photo). */
    onMakeMain?: (image: ProductImage) => void;
}

export function ProductGallerySection({ productId, compact = false, changes, onMakeMain }: ProductGallerySectionProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [altFor, setAltFor] = useState<string | null>(null);
    // The first whole thumbnail in view: the strip scrolls one thumbnail at a time.
    const [first, setFirst] = useState(0);
    const { data: images = [], isLoading } = useProductImagesQuery(productId);
    const { data: galleryUrls = [] } = useProductGalleryUrlsQuery(productId);
    const addImageMutation = useAddProductImageMutation();
    const updateImageMutation = useUpdateProductImageMutation();
    const deleteImageMutation = useDeleteProductImageMutation();
    const reorderMutation = useReorderProductImagesMutation();
    const removeGalleryUrlMutation = useRemoveProductGalleryUrlMutation();

    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const stripRef = useRef<HTMLDivElement>(null);
    // A photo just picked lands at the end of the strip: bring it into sight.
    const pendingCount = changes?.added.length ?? 0;
    const seenPending = useRef(pendingCount);
    useEffect(() => {
        const last = [...(stripRef.current?.querySelectorAll("[data-pending]") ?? [])].pop();
        if (last && pendingCount > seenPending.current) last.scrollIntoView({ block: "nearest", behavior: "smooth" });
        seenPending.current = pendingCount;
    }, [pendingCount]);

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
        if (over && active.id !== over.id && changes) {
            changes.move(String(active.id), String(over.id));
            return;
        }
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

    /** One photo, placed at `order`. False when it was refused or failed (the merchant was told). */
    const uploadFile = async (file: File, order: number): Promise<boolean> => {
        if (!productId) {
            toast.error(t("products.ed.gallery.saveFirst"));
            return false;
        }
        if (!file.type.startsWith("image/")) {
            toast.error(t("products.ed.gallery.onlyImages"));
            return false;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error(t("products.ed.gallery.tooBig"));
            return false;
        }
        try {
            const fileExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
            const fileName = `gallery/${productId}/${Date.now()}.${fileExt}`;

            const { error: uploadError } = await supabase.storage
                .from("product-images")
                .upload(fileName, file, {
                    cacheControl: "3600",
                    upsert: true,
                });

            if (uploadError) throw uploadError;

            const { data: urlData } = supabase.storage
                .from("product-images")
                .getPublicUrl(fileName);

            await addImageMutation.mutateAsync({
                product_id: productId,
                image_url: urlData.publicUrl,
                alt_text: "",
                display_order: order,
            });
            return true;
        } catch (err) {
            // One plain line for the merchant (it showed the raw storage error, in English, twice); the detail goes to the log.
            console.error("[product-gallery] photo not added", err);
            toast.error(t("products.ed.gallery.addFailed"));
            return false;
        }
    };

    // Several photos at once, one after another so each keeps its place in the order.
    const uploadFiles = async (files: File[]) => {
        setUploading(true);
        let added = 0;
        for (const file of files) {
            if (await uploadFile(file, images.length + added)) added++;
        }
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (added > 0) toast.success(t("products.ed.gallery.added"));
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files?.length) return;
        const files = Array.from(e.target.files);
        e.target.value = "";
        if (changes) changes.add(files);
        else uploadFiles(files);
    };

    if (!productId && !changes) {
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
        if (changes) return changes.edit(image.id, { alt_text: alt });
        updateImageMutation.mutate(
            { id: image.id, data: { alt_text: alt } },
            { onError: () => toast.error(t("products.ed.gallery.saveFailed")) },
        );
    };
    const deleteImage = (image: ProductImage) =>
        changes ? changes.remove({ url: image.image_url, imageId: image.id }) : deleteImageMutation.mutate(
            { id: image.id, imageUrl: image.image_url },
            {
                onSuccess: () => toast.success(t("products.ed.gallery.removed")),
                onError: () => toast.error(t("products.ed.gallery.removeFailed")),
            },
        );
    const removeImported = (url: string) =>
        changes || !productId ? changes?.remove({ url }) : removeGalleryUrlMutation.mutate(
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
        // What the merchant sees: saved photos as they will be after «احفظ», then the ones waiting to upload.
        const shown = changes ? changes.arrange(images) : images;
        const pending = changes?.added ?? [];
        const altImage = shown.find((img) => img.id === altFor);
        const thumb = "w-[52px] h-[52px] shrink-0 rounded-xl";
        const isOut = (url: string) => !!changes?.removed.has(url);
        // What a screen reader hears while a photo is dragged by keyboard, in the merchant's words.
        const place = (id: UniqueIdentifier) => shown.findIndex((img) => img.id === id) + 1;
        const announcements: Announcements = {
            onDragStart: ({ active }) => t("productEditor.photos.dragStart", { n: place(active.id) }),
            onDragOver: ({ over }) => (over ? t("productEditor.photos.dragOver", { n: place(over.id) }) : undefined),
            onDragEnd: ({ over }) => (over ? t("productEditor.photos.dragEnd", { n: place(over.id) }) : t("productEditor.photos.dragCancel")),
            onDragCancel: () => t("productEditor.photos.dragCancel"),
        };
        // Three whole thumbnails show; more scroll one at a time (snap), so none rests cut in half,
        // and a count under them says how many wait below (or above, at the end).
        const total = shown.length + pending.length + galleryUrls.length;
        const step = 62; // a thumbnail and its gap
        const below = Math.max(0, total - first - 3);
        const scrollStrip = (to: number) => stripRef.current?.scrollTo({ top: to * step, behavior: "smooth" });
        return (
            <div className="relative">
                <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />
                {/* A column beside the main photo, as tall as it, the add tile always last and in sight.
                    Focus shows as an inset ring: the scroll box clips outlines. */}
                <div className={`flex h-[260px] flex-col ${total > 3 ? "justify-between" : "gap-2.5"}`}>
                <div
                    ref={stripRef}
                    onScroll={(e) => setFirst(Math.round(e.currentTarget.scrollTop / step))}
                    className="flex max-h-[176px] shrink-0 snap-y snap-mandatory flex-col gap-2.5 overflow-y-auto overscroll-contain [scrollbar-width:none]"
                >
                    {isLoading ? (
                        [0, 1, 2].map((i) => <div key={i} className={`${thumb} bg-[var(--card-border)]/60 animate-pulse`} />)
                    ) : (
                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={handleDragEnd}
                            accessibility={{ announcements, screenReaderInstructions: { draggable: t("productEditor.photos.dragHelp") } }}
                        >
                            <SortableContext items={shown.map((img) => img.id)} strategy={verticalListSortingStrategy}>
                                {shown.map((image, i) => (
                                    <SortableImageItem
                                        key={image.id}
                                        image={image}
                                        place={i + 1}
                                        compact
                                        out={isOut(image.image_url)}
                                        onRestore={() => changes?.restore(image.image_url)}
                                        onMakeMain={onMakeMain && (() => onMakeMain(image))}
                                        swapped={changes?.swap?.imageId === image.id}
                                        altOpen={altFor === image.id}
                                        onAlt={() => setAltFor(altFor === image.id ? null : image.id)}
                                        onUpdate={(alt) => saveAlt(image, alt)}
                                        onDelete={() => deleteImage(image)}
                                    />
                                ))}
                            </SortableContext>
                        </DndContext>
                    )}
                    {pending.map((p) => (
                        // Picked, not uploaded yet: it goes up with «احفظ», and its X just lets it go.
                        <div key={p.key} data-pending title={t("productEditor.photo.pending")} className={`group relative ${thumb} snap-start overflow-hidden bg-[var(--card-border)]/40`}>
                            <img src={p.preview} alt={p.file.name} className="w-full h-full object-cover" />
                            {/* Waits for «احفظ»: the save button's yellow, as an edge and an up-arrow badge (a faint ring alone was missed). */}
                            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl shadow-[inset_0_0_0_2px_var(--nav-accent)]" />
                            {!changes?.saving && (
                                <span aria-hidden className="pointer-events-none absolute bottom-1 left-1 flex size-4 items-center justify-center rounded-full bg-[var(--nav-accent)] inset-ring-1 inset-ring-neutral-900">
                                    <ArrowUp className="size-2.5 text-neutral-900" strokeWidth={3} />
                                </span>
                            )}
                            {changes?.saving ? (
                                <span role="status" className="absolute inset-0 flex items-center justify-center bg-black/35">
                                    <Loader2 aria-hidden className="w-4 h-4 animate-spin text-white" />
                                    <span className="sr-only">{t("productEditor.photo.uploading")}</span>
                                </span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => changes?.drop(p.key)}
                                    aria-label={t("productEditor.photo.drop")}
                                    title={t("productEditor.photo.drop")}
                                    className={`absolute top-0.5 right-0.5 ${thumbAction} opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity`}
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    ))}
                    {galleryUrls.map((url, i) => (
                        <div key={`${i}-${url}`} className={`group relative ${thumb} snap-start overflow-hidden bg-[var(--card-border)]/40`}>
                            <img src={url} alt={t("products.ed.gallery.importedAlt")} loading="lazy" className={`w-full h-full object-cover ${isOut(url) ? outImg : ""}`} />
                            {isOut(url) ? (
                                <RestoreButton onRestore={() => changes?.restore(url)} />
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => removeImported(url)}
                                    disabled={removeGalleryUrlMutation.isPending}
                                    aria-label={t("products.ed.photo.remove")}
                                    className={`absolute top-0.5 right-0.5 ${thumbAction} opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity disabled:opacity-50`}
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
                    {total > 3 && (
                        <button
                            type="button"
                            onClick={() => scrollStrip(below > 0 ? first + 3 : 0)}
                            aria-label={below > 0 ? t("productEditor.photos.more") : t("productEditor.photos.top")}
                            className="mx-auto inline-flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full px-1.5 text-[13px] font-semibold tabular-nums text-muted hover:text-foreground"
                        >
                            {below > 0 ? <>+{below}<ChevronDown className="h-3 w-3" /></> : <ChevronUp className="h-3.5 w-3.5" />}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        aria-label={t("products.ed.gallery.add")}
                        title={t("products.ed.gallery.add")}
                        className={`${thumb} border-[1.5px] border-dashed border-[var(--card-border)] text-muted hover:border-[var(--foreground-muted)] hover:text-foreground flex items-center justify-center transition-colors disabled:opacity-50 outline-none! focus-visible:border-solid focus-visible:border-[var(--foreground)] focus-visible:inset-ring-1 focus-visible:inset-ring-[var(--foreground)]`}
                    >
                        {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    </button>
                </div>
                {altImage && (
                    // Beside the strip, over the photo: the strip is too narrow to hold a text box.
                    <div dir={textDir} className="absolute left-full top-0 z-20 ms-3 w-72 space-y-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 shadow-lg">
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
                    multiple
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

/** A photo's small action: 24 px (WCAG 2.5.8), its focus a white ring the thumbnail does not clip. */
// Focused, it turns white with a dark ring: a white ring alone vanished on a light photo.
const thumbAction =
    "w-6 h-6 inline-flex items-center justify-center rounded-full bg-black/60 text-white outline-none! focus-visible:bg-white focus-visible:text-[var(--foreground)] focus-visible:ring-2 focus-visible:ring-[var(--foreground)]";
/** A photo taken out but not saved yet: still in its place, greyed. */
const outImg = "opacity-35 grayscale";

/** A taken-out photo's own undo, always in sight on it until «احفظ». */
function RestoreButton({ onRestore }: { onRestore: () => void }) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            onClick={onRestore}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={t("productEditor.photo.restore")}
            title={t("productEditor.photo.restore")}
            className={`absolute inset-0 m-auto ${thumbAction}`}
        >
            <RotateCcw className="w-3 h-3" />
        </button>
    );
}

function SortableImageItem({
    image,
    place,
    onUpdate,
    onDelete,
    compact = false,
    out = false,
    onRestore,
    onMakeMain,
    swapped = false,
    altOpen = false,
    onAlt,
}: {
    image: ProductImage;
    /** Its place in the strip, from 1: said with its name, so each photo's buttons are told apart. */
    place?: number;
    onUpdate: (alt: string) => void;
    onDelete: () => void;
    /** A bare square thumbnail; the description opens from it (onAlt). */
    compact?: boolean;
    /** Taken out, waiting for «احفظ»: greyed, it cannot move, and its one button puts it back. */
    out?: boolean;
    onRestore?: () => void;
    /** Puts this photo in the main place (the main one takes its place here). */
    onMakeMain?: () => void;
    /** The main photo, here until «احفظ» swaps them: the yellow edge of every change that waits. */
    swapped?: boolean;
    altOpen?: boolean;
    onAlt?: () => void;
}) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: image.id, disabled: out });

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
                // A taken-out photo is not a drag handle: its aria-disabled would also switch off its undo button.
                // A group, not a button: it holds its own buttons, and a button inside a button is not allowed.
                {...(out
                    ? {}
                    : {
                          ...attributes,
                          ...listeners,
                          role: "group",
                          "aria-label": [place && t("productEditor.photo.place", { n: place }), swapped && t("productEditor.photo.swapped"), t("products.ed.gallery.reorder")].filter(Boolean).join(" · "),
                      })}
                title={swapped ? t("productEditor.photo.swapped") : undefined}
                className={`group relative w-[52px] h-[52px] shrink-0 snap-start rounded-xl overflow-hidden bg-[var(--card-border)]/40 ${out ? "" : "cursor-grab active:cursor-grabbing"} outline-none! ${isDragging ? "shadow-lg scale-105" : ""} transition-all`}
            >
                <img src={image.image_url} alt={image.alt_text || t("products.ed.gallery.galleryAlt")} className={`w-full h-full object-cover ${out ? outImg : ""}`} draggable={false} />
                {/* Focus and "description open" draw over the photo: a ring on the box itself sat under it. Dark
                    with a white edge inside, so it shows on any photo. */}
                <span
                    aria-hidden
                    className={`pointer-events-none absolute inset-0 rounded-xl group-focus-visible:shadow-[inset_0_0_0_3px_var(--foreground),inset_0_0_0_5px_white] ${altOpen ? "shadow-[inset_0_0_0_2px_var(--ink)]" : swapped ? "shadow-[inset_0_0_0_2px_var(--nav-accent)]" : ""}`}
                />
                {/* Two quiet corners, so the photo still shows between them: take it out, and a menu for the
                    rest (worded, not an icon to guess). */}
                {out ? (
                    <RestoreButton onRestore={() => onRestore?.()} />
                ) : (
                <span className="pointer-events-none absolute inset-0.5 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 transition-opacity">
                    <button
                        type="button"
                        onClick={onDelete}
                        onPointerDown={(e) => e.stopPropagation()}
                        aria-label={t("products.ed.photo.remove")}
                        title={t("products.ed.photo.remove")}
                        className={`pointer-events-auto absolute top-0 right-0 ${thumbAction}`}
                    >
                        <X className="w-3 h-3" />
                    </button>
                    <DropdownMenu.Root modal={false}>
                        <DropdownMenu.Trigger asChild>
                            <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                aria-label={t("productEditor.photo.actions")}
                                title={t("productEditor.photo.actions")}
                                className={`pointer-events-auto absolute bottom-0 left-0 ${thumbAction} ${altOpen ? "bg-white! text-[var(--foreground)]!" : ""}`}
                            >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                            <DropdownMenu.Content align="start" side="right" sideOffset={6} className="z-50 w-56 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg">
                                {onMakeMain && (
                                    <DropdownMenu.Item className={menuItemClass} onSelect={onMakeMain}>
                                        <span dir={textDir}>{t("productEditor.photo.main")}</span>
                                    </DropdownMenu.Item>
                                )}
                                <DropdownMenu.Item className={menuItemClass} onSelect={() => onAlt?.()}>
                                    <span dir={textDir}>{t("products.ed.gallery.altEdit")}</span>
                                </DropdownMenu.Item>
                            </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                </span>
                )}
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
