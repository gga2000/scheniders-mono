"use client";

import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, X, Link, Loader2, Pencil, RefreshCw } from "lucide-react";
import { uploadProductImage } from "@/lib/upload-product-image";
import { photoReadyToUpload } from "@/lib/product-photos/ready-to-upload";
import { UnreadablePhotoError } from "@/lib/product-photos/shrink";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { ContactSupportButton } from "@/components/support/contact-support-button";

interface ProductImageUploadProps {
    value: string;
    onChange: (url: string) => void;
    productId?: string;
    /**
     * The editor's product card: the photo leads the card, its actions
     * (replace, edit, remove) show on hover, and a photo dropped on it
     * replaces it.
     */
    hero?: boolean;
    /** Opens the photo editor (crop, rotate); hero only. */
    onEdit?: () => void;
    /**
     * Several photos picked or dropped at once: with no main photo yet the first
     * becomes it and the rest go here (the strip beside it); with one, all go here.
     * Without it the picker takes one photo.
     */
    onMoreFiles?: (files: File[]) => void;
}

export function ProductImageUpload({ value, onChange, productId, hero = false, onEdit, onMoreFiles }: ProductImageUploadProps) {
    const { t } = useLanguage();
    const [dragActive, setDragActive] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [needsSupport, setNeedsSupport] = useState(false);
    const [mode, setMode] = useState<"upload" | "url">("upload");
    const [urlInput, setUrlInput] = useState(value || "");
    const inputRef = useRef<HTMLInputElement>(null);

    const handleDrag = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    }, []);

    const uploadFile = async (file: File) => {
        setNeedsSupport(false);
        // Some computers give an iPhone photo no type at all.
        if (!file.type.startsWith("image/") && !/\.hei[cf]$/i.test(file.name)) {
            setError(t("products.image.notImage"));
            return;
        }

        setUploading(true);
        setError(null);

        try {
            onChange(await uploadProductImage(await photoReadyToUpload(file), productId));
        } catch (err) {
            if (err instanceof UnreadablePhotoError) {
                setError(t("products.image.unreadable"));
                return;
            }
            console.error("Upload error:", err);
            const bucketMissing = err instanceof Error && err.message.includes("not found");
            setError(
                bucketMissing
                    ? t("products.image.bucketMissing")
                    : err instanceof Error
                      ? err.message
                      : t("products.image.uploadFailed"),
            );
            // Missing image storage is ours to fix: offer the support button.
            setNeedsSupport(bucketMissing);
        } finally {
            setUploading(false);
        }
    };

    const takeFiles = (list: FileList | null) => {
        const files = Array.from(list ?? []);
        if (files.length === 0) return;
        if (!onMoreFiles || files.length === 1) {
            void uploadFile(files[0]);
            return;
        }
        if (value) {
            onMoreFiles(files);
            return;
        }
        void uploadFile(files[0]);
        onMoreFiles(files.slice(1));
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        takeFiles(e.dataTransfer.files);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        takeFiles(e.target.files);
        // The same photo can be picked again after it was taken out.
        e.target.value = "";
    };

    const handleUrlSubmit = () => {
        if (urlInput.trim()) {
            onChange(urlInput.trim());
        }
    };

    const handleRemove = () => {
        onChange("");
        setUrlInput("");
    };

    const fileInput = (
        <input ref={inputRef} type="file" accept="image/*" multiple={!!onMoreFiles} onChange={handleFileChange} className="hidden" />
    );

    return (
        <div className="space-y-3">
            {/* The product card's photo needs no heading, and a link is rare (4 of 62 photos): it is a quiet line under the zone. */}
            {!hero && (
            <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-foreground">
                    {t("products.image.label")}
                </label>
                <div className="flex bg-[var(--background)] rounded-lg p-0.5 border border-[var(--card-border)]">
                    <button
                        type="button"
                        onClick={() => setMode("upload")}
                        className={cn(
                            "px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5",
                            mode === "upload"
                                ? "bg-[var(--ink)] text-white"
                                : "text-muted hover:text-foreground"
                        )}
                    >
                        <Upload className="w-3 h-3" />
                        {t("products.image.upload")}
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode("url")}
                        className={cn(
                            "px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5",
                            mode === "url"
                                ? "bg-[var(--ink)] text-white"
                                : "text-muted hover:text-foreground"
                        )}
                    >
                        <Link className="w-3 h-3" />
                        {t("products.image.url")}
                    </button>
                </div>
            </div>
            )}

            {/* Current Image Preview */}
            {value && hero && (
                <div
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    className={cn(
                        "group relative w-full aspect-square rounded-2xl overflow-hidden bg-[var(--background)]",
                        dragActive && "ring-2 ring-[var(--ink)] ring-offset-4 ring-offset-[var(--background)]",
                    )}
                >
                    {fileInput}
                    <img
                        // A new photo gets a fresh element: onError hides a broken one inline.
                        key={value}
                        src={value}
                        alt={t("products.image.previewAlt")}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                        }}
                    />
                    {uploading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                            <Loader2 className="w-8 h-8 text-white animate-spin" />
                        </div>
                    )}
                    {/* Shown on hover and on keyboard focus; never covers the photo otherwise. */}
                    <div className="absolute inset-x-3 bottom-3 flex justify-end gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        {/* Round icon buttons: the photo is 260 px wide, too narrow for three labelled ones. */}
                        <button
                            type="button"
                            onClick={() => inputRef.current?.click()}
                            aria-label={t("products.ed.photo.replace")}
                            title={t("products.ed.photo.replace")}
                            className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/95 text-[#1E1E1E] shadow-sm hover:bg-white"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                        {onEdit && (
                            <button
                                type="button"
                                onClick={onEdit}
                                aria-label={t("products.ed.editImage")}
                                title={t("products.ed.editImage")}
                                className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/95 text-[#1E1E1E] shadow-sm hover:bg-white"
                            >
                                <Pencil className="w-4 h-4" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleRemove}
                            aria-label={t("products.ed.photo.remove")}
                            className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/95 text-[#1E1E1E] shadow-sm hover:bg-white"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}
            {value && !hero && (
                <div className="relative w-full aspect-square rounded-xl overflow-hidden border border-[var(--card-border)]">
                    <img
                        // A new photo gets a fresh element: onError hides a broken one inline.
                        key={value}
                        src={value}
                        alt={t("products.image.previewAlt")}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                        }}
                    />
                    <button
                        type="button"
                        onClick={handleRemove}
                        aria-label={t("products.ed.photo.remove")}
                        className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/70 rounded-lg transition-colors"
                    >
                        <X className="w-4 h-4 text-white" />
                    </button>
                </div>
            )}

            {!value && (
                <AnimatePresence mode="wait">
                    {mode === "upload" ? (
                        <motion.div
                            key="upload"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                        >
                            {fileInput}
                            {/* Drop zone: a real button, so the keyboard and the save bar's «الصورة» reach it. */}
                            <button
                                type="button"
                                id="product-photo"
                                disabled={uploading}
                                onDragEnter={handleDrag}
                                onDragLeave={handleDrag}
                                onDragOver={handleDrag}
                                onDrop={handleDrop}
                                onClick={() => inputRef.current?.click()}
                                className={cn(
                                    "relative w-full rounded-xl border-2 border-dashed transition-all cursor-pointer",
                                    hero ? "aspect-square rounded-2xl" : "aspect-[4/3]",
                                    "flex flex-col items-center justify-center gap-3",
                                    dragActive
                                        ? "border-[var(--foreground)] bg-[var(--foreground)]/5"
                                        : "border-[var(--card-border)] hover:border-[var(--foreground)]/50 bg-[var(--card-bg)]",
                                    uploading && "pointer-events-none opacity-50"
                                )}
                            >
                                {uploading ? (
                                    <>
                                        <Loader2 className="w-8 h-8 text-[var(--foreground)] animate-spin" />
                                        <span className="text-sm text-muted">{t("products.image.uploading")}</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="w-12 h-12 rounded-xl bg-[var(--pastel-yellow)] flex items-center justify-center">
                                            {/* The tile stays pale yellow in dark mode too, so the arrow stays dark on it. */}
                                            <Upload className="w-6 h-6 text-amber-800" />
                                        </span>
                                        <span className="text-center">
                                            <span className="block text-sm font-medium text-foreground">
                                                {dragActive ? t("products.image.dropHere") : onMoreFiles ? t("productEditor.photo.pickMany") : t("products.image.clickOrDrag")}
                                            </span>
                                            {onMoreFiles && <span className="block text-[13px] text-foreground/80 mt-1">{t("productEditor.photo.firstMain")}</span>}
                                            <span className="block text-xs text-muted mt-1">
                                                {t("products.image.formats")}
                                            </span>
                                        </span>
                                    </>
                                )}
                            </button>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="url"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                        >
                            {/* URL Input */}
                            <div className="flex gap-2">
                                <input
                                    type="url"
                                    value={urlInput}
                                    onChange={(e) => setUrlInput(e.target.value)}
                                    placeholder="https://example.com/image.jpg"
                                    className="flex-1 px-4 py-3 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                                />
                                <button
                                    type="button"
                                    onClick={handleUrlSubmit}
                                    disabled={!urlInput.trim()}
                                    className="px-4 py-3 bg-[var(--ink)] text-white rounded-xl font-medium hover:opacity-90 transition-all disabled:opacity-50"
                                >
                                    {t("products.image.add")}
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            )}
            {hero && !value && (
                <button
                    type="button"
                    onClick={() => setMode(mode === "url" ? "upload" : "url")}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted underline-offset-4 hover:text-foreground hover:underline"
                >
                    {mode === "url" ? <Upload aria-hidden className="h-3.5 w-3.5" /> : <Link aria-hidden className="h-3.5 w-3.5" />}
                    {mode === "url" ? t("productEditor.photo.useUpload") : t("productEditor.photo.useLink")}
                </button>
            )}

            {/* Error Message */}
            {error && (
                <p className="text-sm text-rose-600 flex items-center gap-2 dark:text-rose-300">
                    <X className="w-4 h-4" />
                    {error}
                </p>
            )}
            {error && needsSupport && (
                <ContactSupportButton errorCode="products.image.bucketMissing" errorMessage={error} />
            )}
        </div>
    );
}
