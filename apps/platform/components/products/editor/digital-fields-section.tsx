"use client";

import { useState, useRef } from "react";
import { Download, Key, FileText, Upload, Loader2, ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { publicEnv as env } from "@/lib/env-public";
import {
    DIGITAL_FILES_BUCKET,
    DIGITAL_FILE_MAX_BYTES,
    DIGITAL_FILE_TYPES,
    digitalFilePath,
    digitalFilePathOf,
    digitalFileRef,
    digitalFileType,
} from "@/lib/digital-file";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";

import type { ProductEditorFormData } from "@/hooks/use-product-editor";

interface DigitalFieldsSectionProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
}

/** How long a link to open the shop's own file lasts: long enough to open it, no longer. */
const OPEN_LINK_SECONDS = 60;

export function DigitalFieldsSection({ formData, updateField }: DigitalFieldsSectionProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    // A file uploaded here sits in the private bucket and opens only through a signed link.
    const privatePath = formData.download_url ? digitalFilePathOf(formData.download_url, env.NEXT_PUBLIC_SUPABASE_URL) : null;

    const handleFileUpload = async (file: File) => {
        if (file.size > DIGITAL_FILE_MAX_BYTES) {
            toast.error(t("products.digital.tooBig"));
            return;
        }
        const kind = digitalFileType(file.name);
        if (!kind) {
            toast.error(t("products.digital.badType"));
            return;
        }
        if (!tenantId) {
            toast.error(t("products.digital.uploadFailed"));
            return;
        }

        setUploading(true);
        try {
            // The shop's own folder in the private bucket, stored under the
            // type its extension names (the bucket refuses any other type).
            const path = digitalFilePath(tenantId, kind.ext);
            const { error: uploadError } = await supabase.storage
                .from(DIGITAL_FILES_BUCKET)
                .upload(path, file, { contentType: kind.contentType, upsert: false });

            if (uploadError) throw uploadError;

            updateField("download_url", digitalFileRef(env.NEXT_PUBLIC_SUPABASE_URL, path));
            updateField("file_size", formatFileSize(file.size));
            toast.success(t("products.digital.uploaded"));
        } catch (err) {
            console.error("Upload error:", err);
            toast.error(t("products.digital.uploadFailed"));
        } finally {
            setUploading(false);
        }
    };

    const openPrivateFile = async (path: string) => {
        // The tab is opened in the click itself: Safari blocks one opened
        // after the await. "noopener" would hand back no tab to send to the
        // link, so the tab's opener is cut by hand before it goes anywhere.
        const tab = window.open("", "_blank");
        if (!tab) {
            toast.error(t("products.digital.openFailed"));
            return;
        }
        tab.opener = null;
        const { data, error } = await supabase.storage.from(DIGITAL_FILES_BUCKET).createSignedUrl(path, OPEN_LINK_SECONDS);
        if (error || !data?.signedUrl) {
            tab.close();
            console.error("Digital file link error:", error);
            toast.error(t("products.digital.openFailed"));
            return;
        }
        tab.location.replace(data.signedUrl);
    };

    return (
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted uppercase tracking-wider flex items-center gap-2">
                <Download className="w-4 h-4" />
                {t("products.digital.title")}
            </h2>

            {/* File Upload / URL */}
            <div className="space-y-3">
                <label className="block text-sm font-medium text-foreground">
                    {t("products.digital.file")}
                </label>

                {formData.download_url ? (
                    <div className="flex items-center gap-3 p-3 bg-[var(--pastel-green)] rounded-xl">
                        <FileText className="w-5 h-5 text-green-700 shrink-0 dark:text-green-300" />
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-green-800 truncate dark:text-green-300">
                                {formData.download_url.split('/').pop()}
                            </p>
                            {formData.file_size && (
                                <p className="text-xs text-green-700 dark:text-green-300">{/^\d+$/.test(formData.file_size) ? formatFileSize(Number(formData.file_size)) : formData.file_size}</p>
                            )}
                        </div>
                        {privatePath ? (
                            <button
                                type="button"
                                onClick={() => void openPrivateFile(privatePath)}
                                aria-label={t("products.digital.open")}
                                title={t("products.digital.open")}
                                className="p-1.5 text-green-700 hover:text-green-900 transition-colors dark:text-green-300 dark:hover:text-green-300"
                            >
                                <ExternalLink className="w-4 h-4" />
                            </button>
                        ) : (
                            <a
                                href={formData.download_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 text-green-700 hover:text-green-900 transition-colors dark:text-green-300 dark:hover:text-green-300"
                            >
                                <ExternalLink className="w-4 h-4" />
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                updateField("download_url", "");
                                updateField("file_size", "");
                            }}
                            className="text-xs text-green-700 hover:text-green-900 font-medium dark:text-green-300 dark:hover:text-green-300"
                        >
                            {t("products.digital.remove")}
                        </button>
                    </div>
                ) : (
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className="flex flex-col items-center justify-center gap-2 p-6 bg-[var(--background)] border-2 border-dashed border-[var(--card-border)] rounded-xl cursor-pointer hover:border-[var(--ink)]/30 transition-colors"
                    >
                        {uploading ? (
                            <Loader2 className="w-6 h-6 text-muted animate-spin" />
                        ) : (
                            <Upload className="w-6 h-6 text-muted" />
                        )}
                        <p className="text-sm text-muted">
                            {uploading ? t("products.digital.uploading") : t("products.digital.clickUpload")}
                        </p>
                    </div>
                )}

                <input
                    ref={fileInputRef}
                    type="file"
                    accept={DIGITAL_FILE_ACCEPT}
                    className="hidden"
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file);
                    }}
                />

                {/* Or paste URL */}
                <div>
                    <label htmlFor="product-download-url" className="block text-xs text-muted mb-1">{t("products.digital.pasteUrl")}</label>
                    <input
                        id="product-download-url"
                        type="url"
                        value={formData.download_url || ""}
                        onChange={(e) => updateField("download_url", e.target.value)}
                        placeholder="https://example.com/file.zip"
                        className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                    />
                </div>
            </div>

            {/* License Key Pattern */}
            <div>
                <label htmlFor="product-license-pattern" className="block text-sm font-medium text-foreground mb-2 flex items-center gap-2">
                    <Key className="w-4 h-4 text-muted" />
                    {t("products.digital.licensePattern")}
                    <span className="text-xs text-muted">{t("products.digital.optional")}</span>
                </label>
                <input
                    id="product-license-pattern"
                    type="text"
                    value={formData.license_key_pattern || ""}
                    onChange={(e) => updateField("license_key_pattern", e.target.value)}
                    placeholder={t("products.digital.licensePh")}
                    className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all"
                />
                <p className="text-xs text-muted mt-1">
                    {t("products.digital.licenseHint")}
                </p>
            </div>
        </div>
    );
}

/** The file picker offers only the kinds the shop can sell. */
const DIGITAL_FILE_ACCEPT = Object.keys(DIGITAL_FILE_TYPES).map((ext) => `.${ext}`).join(",");

function formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
    return (bytes / (1024 * 1024 * 1024)).toFixed(1) + " GB";
}
