"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, ShoppingBag } from "lucide-react";
import type { StoreConfigV2 } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { foundationDoneCount, FOUNDATION_STEPS, type FoundationStatus } from "@/lib/merchant-guide/foundation";
import { lineText, type GuideLocale } from "@/lib/merchant-guide/script";
import { FOUNDATION_LABELS } from "@/lib/merchant-guide/steps";
import { LOGO_TYPES, logoProblem, uploadTenantAsset } from "@/lib/tenant-asset-upload";
import { cn } from "@/lib/utils";
import { GuideCoachCard } from "./guide-coach-card";
import { GuidePill } from "./guide-pill";
import type { GuideTrackStep } from "./guide-track";
import { guideShopKey, saveShopDetails, type ShopDetailsChange } from "./use-merchant-guide-data";
import { useGuideVoice } from "./use-guide-voice";

/** The store's name field allows this many characters (store editor, brand kit). */
const NAME_MAX = 80;

/**
 * The shop step, done on the guide card itself: the shop's name and logo,
 * a small picture of the shop's top bar with both, and «حفظ».
 *
 * It used to walk the merchant to the store editor through the «المتجر»
 * tab, but on a brand-new shop that tab opens the store picker, where the
 * guide is hidden, and the guide seemed to vanish (Ali, 29 Nov). One upload
 * doesn't need a page: it saves into the store draft, the same place the
 * editor writes, and ticks the step there and then.
 */
export function GuideShopStep({
    tenantId,
    done,
    revisit,
    logoLater,
    onLater,
    status,
    working,
    businessName,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    onBack,
    onReturn,
    track,
}: {
    tenantId: string;
    /** The shop has its name and logo. */
    done: boolean;
    /** The merchant came back to this step with the back arrow: Next returns to where they stopped. */
    revisit: boolean;
    /** The merchant put the logo off for later; then it is the last thing left before opening. */
    logoLater: boolean;
    /** Puts the logo off for later. */
    onLater: () => void;
    status: FoundationStatus;
    /** What the editor holds now (draft, else the live config). */
    working: StoreConfigV2 | null;
    /** The name the shop signed up with, for a store whose config has none. */
    businessName: string;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    onBack: (() => void) | null;
    onReturn: () => void;
    track?: { steps: readonly GuideTrackStep[]; labels: boolean };
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const queryClient = useQueryClient();
    const inputId = useId();
    const [minimized, setMinimized] = useState(false);

    const savedName = working?.brand_kit?.identity?.name?.trim() ?? "";
    const savedLogo = working?.brand_kit?.identity?.logo_url?.trim() ?? "";
    const [name, setName] = useState(savedName || businessName.trim());
    // A logo picked on this card: shown at once from the file while it uploads.
    const [picked, setPicked] = useState<{ preview: string; url: string | null } | null>(null);
    const [logoError, setLogoError] = useState<string | null>(null);
    const [dragging, setDragging] = useState(false);
    const [saving, setSaving] = useState(false);
    const previewRef = useRef<string | null>(null);

    useEffect(
        () => () => {
            if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        },
        [],
    );

    const line = logoLater && !revisit && !done ? "shop.logoLast" : "shop.card";
    const voice = useGuideVoice(line, lineText(line, locale), locale, soundOn && !minimized);

    const label = t("guide.phase.foundation");
    const doneCount = foundationDoneCount(status);
    if (minimized) {
        return <GuidePill left={pillLeft} label={label} done={doneCount} total={FOUNDATION_STEPS.length} onOpen={() => setMinimized(false)} />;
    }

    const pick = async (file: File | undefined): Promise<void> => {
        if (!file) return;
        const problem = logoProblem(file);
        if (problem) {
            setLogoError(t(problem === "type" ? "guide.shop.logoType" : "guide.shop.logoSize"));
            return;
        }
        setLogoError(null);
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        const preview = URL.createObjectURL(file);
        previewRef.current = preview;
        setPicked({ preview, url: null });
        try {
            const url = await uploadTenantAsset(tenantId, file, "brand-identity-logo");
            // A second pick while this one uploaded wins.
            setPicked((now) => (now?.preview === preview ? { preview, url } : now));
        } catch {
            setPicked((now) => (now?.preview === preview ? null : now));
            setLogoError(t("guide.shop.logoFailed"));
        }
    };

    const onDrop = (e: DragEvent<HTMLLabelElement>): void => {
        e.preventDefault();
        setDragging(false);
        void pick(e.dataTransfer.files[0]);
    };

    const trimmed = name.trim().replace(/\s+/g, " ");
    const uploading = picked !== null && picked.url === null;
    const logoShown = picked?.preview ?? savedLogo;
    const change: ShopDetailsChange = {
        ...(trimmed && trimmed !== savedName ? { name: trimmed } : {}),
        ...(picked?.url && picked.url !== savedLogo ? { logoUrl: picked.url } : {}),
    };
    const changed = change.name !== undefined || change.logoUrl !== undefined;
    const ready = trimmed.length > 0 && (savedLogo !== "" || picked?.url != null);

    const save = async (after?: () => void): Promise<void> => {
        setSaving(true);
        try {
            await saveShopDetails(tenantId, working, change);
            // The step ticks from the shop itself: read it again now, not in a few seconds.
            await queryClient.invalidateQueries({ queryKey: guideShopKey(tenantId) });
            after?.();
        } catch {
            toast.error(t("guide.shop.saveFailed"));
        } finally {
            setSaving(false);
        }
    };

    // A visit back with nothing changed just carries on; anything else saves.
    const next =
        (done || revisit) && !changed
            ? { label: t("guide.next"), onClick: onReturn }
            : {
                  label: t(saving ? "guide.shop.saving" : "guide.shop.save"),
                  onClick: () => void save(revisit ? onReturn : undefined),
                  busy: saving || uploading || !ready,
              };
    // No logo yet: the merchant may carry on, with a changed name kept, and add it before the shop opens.
    const later =
        !done && !revisit && !logoLater && picked === null && savedLogo === ""
            ? { label: t("guide.logoLater"), onClick: () => void (changed ? save(onLater) : onLater()) }
            : undefined;

    const progress = t("guide.progress", { done: FOUNDATION_STEPS.indexOf("shop") + 1, total: FOUNDATION_STEPS.length });
    const heading = track ? `${label} · ${progress}` : `${label} · ${t(FOUNDATION_LABELS.shop.labelKey)} · ${progress}`;
    const shownName = trimmed || t("guide.shop.namePlaceholder");

    return (
        <>
            <GuideCoachCard
                heading={heading}
                voice={voice}
                soundOn={soundOn}
                onToggleSound={onToggleSound}
                checkText={t(FOUNDATION_LABELS.shop.checkKey)}
                box={null}
                dockLeft={pillLeft}
                onBack={onBack}
                track={track}
                next={next}
                later={later}
                done={done}
                onMinimize={() => setMinimized(true)}
            >
                <div className="grid gap-3" data-testid="merchant-guide-shop-form">
                    <div className="grid gap-1.5">
                        <label htmlFor={inputId} dir={dir} className="text-left text-xs font-semibold text-neutral-400">
                            {t("guide.shop.name")}
                        </label>
                        <input
                            id={inputId}
                            dir="auto"
                            value={name}
                            maxLength={NAME_MAX}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t("guide.shop.namePlaceholder")}
                            data-testid="merchant-guide-shop-name"
                            className="h-11 rounded-xl border border-white/20 bg-white/5 px-3.5 text-[15px] font-semibold text-white placeholder:text-neutral-500 focus:border-[var(--nav-accent)] focus:outline-none"
                        />
                    </div>

                    <label
                        onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={onDrop}
                        data-testid="merchant-guide-shop-logo"
                        className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-white/30 p-2.5 transition-colors hover:border-white/60 hover:bg-white/5 focus-within:border-[var(--nav-accent)]",
                            dragging && "border-[var(--nav-accent)] bg-white/10",
                        )}
                    >
                        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-white">
                            {logoShown ? (
                                // eslint-disable-next-line @next/next/no-img-element -- blob: previews aren't loadable by next/image
                                <img src={logoShown} alt={t("guide.shop.logoAlt")} className="h-full w-full object-contain" />
                            ) : (
                                <ImagePlus className="h-5 w-5 text-neutral-500" aria-hidden="true" />
                            )}
                        </span>
                        <span dir={dir} className="grid min-w-0 gap-0.5 text-left">
                            <span className="text-sm font-semibold text-white">
                                {uploading && <Loader2 className="me-1.5 inline h-3.5 w-3.5 animate-spin align-[-2px]" aria-hidden="true" />}
                                {t(uploading ? "guide.shop.logoUploading" : logoShown ? "guide.shop.logoChange" : "guide.shop.logoPick")}
                            </span>
                            <span className="text-xs text-neutral-400">{t("guide.shop.logoRules")}</span>
                        </span>
                        <input
                            type="file"
                            accept={LOGO_TYPES.join(",")}
                            className="sr-only"
                            disabled={saving}
                            data-testid="merchant-guide-shop-logo-input"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                // The same file picked again still counts.
                                e.target.value = "";
                                void pick(file);
                            }}
                        />
                    </label>
                    {logoError && (
                        <p role="alert" dir={dir} className="-mt-1 text-left text-xs font-medium text-[#FF5A6E]">
                            {logoError}
                        </p>
                    )}

                    <div className="grid gap-1">
                        <div className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-neutral-900" aria-hidden="true">
                            <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-neutral-100">
                                {logoShown ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- blob: previews aren't loadable by next/image
                                    <img src={logoShown} alt="" className="h-full w-full object-contain" />
                                ) : (
                                    <ImagePlus className="h-3.5 w-3.5 text-neutral-400" />
                                )}
                            </span>
                            <span dir="auto" className={cn("min-w-0 flex-1 truncate text-left text-sm font-bold", !trimmed && "text-neutral-400")}>
                                {shownName}
                            </span>
                            <ShoppingBag className="h-4 w-4 shrink-0" />
                        </div>
                        <p dir={dir} className="text-left text-[11px] text-neutral-500">
                            {t("guide.shop.preview")}
                        </p>
                    </div>
                </div>
            </GuideCoachCard>
            <GuidePill left={pillLeft} label={label} done={doneCount} total={FOUNDATION_STEPS.length} />
        </>
    );
}
