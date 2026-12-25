"use client";

// =====================================================================
// OnboardingWizard — store-creation
// =====================================================================
// Post-signup guided setup so a first-time merchant lands in the editor
// on a real, branded store instead of 16 empty pages.
//
// Steps:
//   1. What you sell — picks a vertical, which recommends a template.
//   2. Pick a starter template (recommended one highlighted).
//   3. Business basics — name, WhatsApp, brand colour.
//   → "Create my store" seeds `store_config_v2_draft` and opens the editor.
// Under every step: «تريد نساعدك بالإعداد؟», our team calls and sets it up.
// =====================================================================

import { useCallback, useState, type CSSProperties } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    ArrowRight,
    Baby,
    Scissors,
    BookOpen,
    Car,
    Check,
    Dumbbell,
    Gem,
    Gift,
    Heart,
    ImagePlus,
    Loader2,
    Package,
    Shirt,
    ShoppingBasket,
    Smartphone,
    Sofa,
    Sparkles,
    Store,
    UtensilsCrossed,
    X,
    type LucideIcon,
} from "lucide-react";
import { LOGO_MAX_BYTES, uploadTenantAsset } from "@/lib/tenant-asset-upload";
import { resolveContentPack } from "@/lib/store-templates/content-packs";
import { storeCopySchema, containsFabricatedClaim, type StoreCopy } from "@/lib/store-copy";
import { z } from "zod";
import {
    buildStarterStoreConfigV2,
    STARTER_TEMPLATES,
    starterTaxonomy,
    type WizardIndustry,
} from "@/lib/starter-store";
import { cn } from "@/lib/utils";
import { useErrorText } from "@/hooks/use-error-text";
import { useLanguage } from "@/hooks/use-language";
import { authedFetch } from "@/lib/authed-fetch";
import { attributeTemplatesFor, businessTypesOfIndustry, industryIdFor, mergeAttributeSets, packIdFor } from "@/lib/business-types";
import { LookStep } from "./look-step";
import { PickedLook } from "./picked-look";
import { SetupHelpOffer } from "./setup-help-offer";
import { latinDigitsValue } from "@/lib/latin-digits-input";

interface OnboardingWizardProps {
    tenantId: string;
    defaultBusinessName: string;
    defaultWhatsapp?: string;
    industries: WizardIndustry[];
    /** What the store sells, ticked at signup (B10); empty for older stores. */
    businessTypes: string[];
}

/** Curated brand-colour presets — covers the common storefront palettes. */
/* S3-09: the wizard no longer asks for a brand colour — every starter
 * template ships a designed, AA-validated palette, and a post-hoc primary
 * override quietly fought it. Colour lives in the Brand Kit (with its
 * contrast guard) where changing it is a decision, not a signup toll. */

/**
 * Lucide icon registry keyed on the icon name stored in the `industries` DB
 * table. Covers all 14 seeded rows plus common extras for newly-added rows.
 */
const ICON_REGISTRY: Record<string, LucideIcon> = {
    Baby,
    Scissors,
    BookOpen,
    Car,
    Dumbbell,
    Gem,
    Gift,
    Heart,
    Package,
    Shirt,
    ShoppingBasket,
    Smartphone,
    Sofa,
    Sparkles,
    Store,
    UtensilsCrossed,
};

type Step = 0 | 1 | 2;

/** The look a trade starts with: picked already on the wall, and the one every plan opens. */
const recommendedLook = (industry: WizardIndustry | undefined) => industry?.recommended_template_id ?? STARTER_TEMPLATES[0]?.id ?? "";

export function OnboardingWizard({
    tenantId,
    defaultBusinessName,
    defaultWhatsapp,
    industries,
    businessTypes,
}: OnboardingWizardProps) {
    const router = useRouter();
    const { t, language } = useLanguage();
    const errorText = useErrorText();
    const isAr = language === "ar";

    const [step, setStep] = useState<Step>(0);
    // The trade picked at signup is already ticked here; keeping it keeps the
    // pack that fits it exactly (perfume, not the wider beauty row).
    const signupIndustryId = industryIdFor(businessTypes, industries);
    const [vertical, setVertical] = useState<string | null>(signupIndustryId);
    const [templateId, setTemplateId] = useState<string>(
        STARTER_TEMPLATES[0]?.id ?? "",
    );
    const [businessName, setBusinessName] = useState(defaultBusinessName);
    const [whatsapp, setWhatsapp] = useState(defaultWhatsapp ?? "");
    const [logoUrl, setLogoUrl] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // What the merchant sells, in their own words, and the copy written from
    // it. Both optional: skip the box and the store gets the niche pack's
    // words, which is exactly what shipped before this existed.
    const [sells, setSells] = useState("");
    const [copy, setCopy] = useState<StoreCopy | null>(null);
    // The store text is being written from the description: creating now
    // would seed the pack's words over what the merchant just typed.
    const [copyWriting, setCopyWriting] = useState(false);

    const industry = industries.find((i) => i.id === vertical);
    const recommendedId = recommendedLook(industry);
    const basicsValid = businessName.trim().length > 0;
    const canCreate = basicsValid && templateId.length > 0 && !copyWriting;

    const handlePickVertical = (picked: WizardIndustry) => {
        setVertical(picked.id);
        // Copy was written for the previous trade's pack; a different trade
        // must not seed it.
        if (picked.id !== vertical) setCopy(null);
        setTemplateId(recommendedLook(picked));
        setStep(1);
    };

    const handlePickLook = (id: string) => {
        setTemplateId(id);
        setStep(2);
    };

    const handleCreate = async () => {
        if (!canCreate || submitting) return;
        setSubmitting(true);
        setError(null);

        // Industry rows come from the DB with uuid ids — the copy-pack
        // resolver matches on the NAME (works for slug fallbacks too).
        const industryName = industry?.name ?? vertical ?? undefined;
        // Niche → content pack: the words, the starter categories and the
        // attributes, as the chosen template words them.
        const signupPackId = vertical && vertical === signupIndustryId ? packIdFor(businessTypes) : undefined;
        const pack = resolveContentPack(signupPackId ?? industryName);
        const taxonomy = starterTaxonomy(pack.id, templateId);
        // The pack's attributes, then the ready sets for what the store sells
        // (a key both name is written once).
        const attributeDefs = mergeAttributeSets(
            taxonomy.attribute_defs,
            ...attributeTemplatesFor(businessTypes).map((template) => template.attributes),
        );
        const config = buildStarterStoreConfigV2({
            templateId,
            packId: pack.id,
            ...(copy ? { copy } : {}),
            industryId: industryName,
            businessName: businessName.trim(),
            logoUrl: logoUrl ?? undefined,
            whatsappNumber: whatsapp.trim() || undefined,
        });

        try {
            const res = await fetch("/api/store-config-v2/seed", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    config,
                    categories: taxonomy.categories,
                    attribute_defs: attributeDefs,
                }),
            });
            if (!res.ok) {
                const data = (await res.json().catch(() => ({}))) as {
                    error?: string;
                };
                setError(data.error || t("wizard.error.create"));
                setSubmitting(false);
                return;
            }
            router.push("/store/edit?welcome=1");
        } catch {
            setError(t("wizard.error.network"));
            setSubmitting(false);
        }
    };

    return (
        // The wall of looks takes the page's width; the other steps are a column.
        <div dir={isAr ? "rtl" : "ltr"} className={cn("mx-auto px-4 py-10 sm:py-14", step === 1 ? "max-w-6xl" : "max-w-2xl")}>
            {/* Header */}
            <div className="mb-8 text-center">
                <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground text-background">
                    <Store className="h-6 w-6" />
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    {t("wizard.title")}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    {t("wizard.subtitle")}
                </p>
            </div>

            <StepHeader step={step} isAr={isAr} t={t} />

            <div className="rounded-2xl border border-border bg-(--card-bg) p-6 shadow-(--card-shadow)">
                {step === 0 ? (
                    <IntentStep
                        industries={industries}
                        selected={vertical}
                        onSelect={handlePickVertical}
                        isAr={isAr}
                        t={t}
                    />
                ) : step === 1 ? (
                    <LookStep
                        lookId={templateId}
                        recommendedId={recommendedId}
                        trades={industry && vertical !== signupIndustryId ? businessTypesOfIndustry(industry) : businessTypes}
                        onPick={handlePickLook}
                    />
                ) : (
                    <BasicsStep
                        tenantId={tenantId}
                        businessName={businessName}
                        onBusinessName={setBusinessName}
                        logoUrl={logoUrl}
                        onLogoUrl={setLogoUrl}
                        whatsapp={whatsapp}
                        onWhatsapp={setWhatsapp}
                        sells={sells}
                        onSells={(v) => {
                            setSells(v);
                            // Editing the description invalidates copy written
                            // from the old one — never seed a stale answer.
                            setCopy(null);
                        }}
                        copy={copy}
                        onCopy={setCopy}
                        onCopyWriting={setCopyWriting}
                        packId={resolveContentPack(industry?.name ?? vertical ?? undefined).id}
                        t={t}
                    />
                )}

                {error && (
                    <p
                        role="alert"
                        className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                    >
                        {errorText(error)}
                    </p>
                )}

                {/* Footer nav (step 0 advances on selection → no Continue) */}
                {step > 0 && (
                    <div
                        className={cn(
                            "mt-6 flex items-center justify-between gap-3",
                            // Under a wall of looks it would be far down the page.
                            step === 1 && "sticky bottom-0 -mx-6 -mb-6 rounded-b-2xl border-t border-border bg-(--card-bg) px-6 py-4",
                        )}
                    >
                        <button
                            type="button"
                            onClick={() => setStep((s) => (s - 1) as Step)}
                            disabled={submitting}
                            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                        >
                            {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                            {t("wizard.nav.back")}
                        </button>

                        {step === 1 ? (
                            <div className="flex min-w-0 items-center gap-4">
                                <PickedLook lookId={templateId} />
                                <button
                                    type="button"
                                    onClick={() => setStep(2)}
                                    disabled={!templateId}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-foreground px-5 py-2.5 text-sm font-semibold text-background shadow-(--card-shadow) transition-all duration-150 hover:-translate-y-px hover:shadow-(--card-shadow-hover) disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {t("wizard.nav.continue")}
                                    {isAr ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={handleCreate}
                                disabled={!canCreate || submitting}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-foreground px-5 py-2.5 text-sm font-semibold text-background shadow-(--card-shadow) transition-all duration-150 hover:-translate-y-px hover:shadow-(--card-shadow-hover) disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        {t("wizard.nav.creating")}
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="h-4 w-4" />
                                        {t("wizard.nav.create")}
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className="mx-auto max-w-2xl">
                <SetupHelpOffer defaultPhone={defaultWhatsapp ?? ""} />
            </div>

            <p className="mt-4 text-center text-xs text-muted-foreground">
                {t("wizard.footer")}
            </p>
        </div>
    );
}

type TFn = (key: string, fallbackOrVars?: string | Record<string, string | number>, vars?: Record<string, string | number>) => string;

function StepHeader({ step, isAr, t }: { step: Step; isAr: boolean; t: TFn }) {
    const steps = [t("wizard.step.industry"), t("wizard.step.template"), t("wizard.step.basics")];
    return (
        <ol className="mb-5 flex items-center justify-center gap-3">
            {steps.map((label, i) => {
                const active = i === step;
                const done = i < step;
                return (
                    <li key={label} className="flex items-center gap-2">
                        <span
                            className={cn(
                                "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors",
                                active
                                    ? "bg-foreground text-background"
                                    : done
                                      ? "bg-emerald-500 text-white"
                                      : "bg-muted text-muted-foreground",
                            )}
                        >
                            {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                        </span>
                        <span
                            className={cn(
                                "hidden text-xs font-medium sm:inline",
                                active ? "text-foreground" : "text-muted-foreground",
                            )}
                        >
                            {label}
                        </span>
                        {i < steps.length - 1 && (
                            <span className="mx-1 text-muted-foreground/50 dark:text-muted-foreground">{isAr ? "←" : "→"}</span>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}

function IntentStep({
    industries,
    selected,
    onSelect,
    isAr,
    t,
}: {
    industries: WizardIndustry[];
    selected: string | null;
    onSelect: (industry: WizardIndustry) => void;
    isAr: boolean;
    t: TFn;
}) {
    return (
        <div>
            <div className="mb-4">
                <h2 className="text-sm font-semibold text-foreground">
                    {t("wizard.intent.heading")}
                </h2>
                <p className="text-xs text-muted-foreground">
                    {t("wizard.intent.subtitle")}
                </p>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {industries.map((industry) => {
                    const Icon =
                        (industry.icon ? ICON_REGISTRY[industry.icon] : null) ?? Store;
                    const active = industry.id === selected;
                    const label = isAr ? (industry.name_ar ?? industry.name) : industry.name;
                    const color = industry.color ?? "#6B7280";
                    return (
                        <li key={industry.id}>
                            <button
                                type="button"
                                aria-pressed={active}
                                onClick={() => onSelect(industry)}
                                className={cn(
                                    "flex h-full w-full flex-col items-start gap-2 rounded-xl border bg-(--card-bg) p-3.5 text-start transition-all duration-150",
                                    active
                                        ? "border-foreground ring-1 ring-foreground"
                                        : "border-border shadow-(--card-shadow) hover:-translate-y-0.5 hover:border-(--border-hover)",
                                )}
                            >
                                <span
                                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-(--trade-soft) text-(--trade) dark:bg-[color-mix(in_oklab,var(--trade)_30%,transparent)] dark:text-[color-mix(in_oklab,var(--trade)_45%,white)]"
                                    style={{ "--trade": color, "--trade-soft": `${color}18` } as CSSProperties}
                                >
                                    <Icon className="h-4.5 w-4.5" />
                                </span>
                                <span className="text-sm font-semibold text-foreground">
                                    {label}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function Field({
    label,
    hint,
    children,
}: {
    label: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
                {label}
            </label>
            {children}
            {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

function BasicsStep({
    tenantId,
    businessName,
    onBusinessName,
    logoUrl,
    onLogoUrl,
    whatsapp,
    onWhatsapp,
    sells,
    onSells,
    copy,
    onCopy,
    onCopyWriting,
    packId,
    t,
}: {
    tenantId: string;
    businessName: string;
    onBusinessName: (v: string) => void;
    logoUrl: string | null;
    onLogoUrl: (v: string | null) => void;
    whatsapp: string;
    onWhatsapp: (v: string) => void;
    sells: string;
    onSells: (v: string) => void;
    copy: StoreCopy | null;
    onCopy: (c: StoreCopy | null) => void;
    onCopyWriting: (writing: boolean) => void;
    packId: string;
    t: TFn;
}) {
    const inputCls =
        "w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none";

    return (
        <div className="space-y-5">
            <Field label={t("wizard.basics.businessName")}>
                <input
                    type="text"
                    value={businessName}
                    onChange={(e) => onBusinessName(e.target.value)}
                    placeholder={t("wizard.basics.businessNamePlaceholder")}
                    className={inputCls}
                />
            </Field>

            <StoreCopyField
                businessName={businessName}
                packId={packId}
                sells={sells}
                onSells={onSells}
                copy={copy}
                onCopy={onCopy}
                onWriting={onCopyWriting}
                inputCls={inputCls}
                t={t}
            />

            <Field label={t("wizard.basics.logo")} hint={t("wizard.basics.logoHint")}>
                <LogoField
                    tenantId={tenantId}
                    logoUrl={logoUrl}
                    onChange={onLogoUrl}
                    t={t}
                />
            </Field>

            <Field
                label={t("wizard.basics.whatsapp")}
                hint={t("wizard.basics.whatsappHint")}
            >
                <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => onWhatsapp(latinDigitsValue(e))}
                    placeholder="07XXXXXXXX"
                    className={inputCls}
                />
            </Field>

            {/* S3-09: delivery fees + brand colour dropped from the wizard —
                the template palette stands, and the delivery fee is a
                launch-checklist step that appears only while unset. */}
        </div>
    );
}

function LogoField({
    tenantId,
    logoUrl,
    onChange,
    t,
}: {
    tenantId: string;
    logoUrl: string | null;
    onChange: (url: string | null) => void;
    t: TFn;
}) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleUpload = useCallback(
        async (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // allow re-picking the same file
            if (!file) return;
            setError(null);
            if (file.size > LOGO_MAX_BYTES) {
                setError(t("wizard.logo.errorSize"));
                return;
            }
            setUploading(true);
            try {
                onChange(await uploadTenantAsset(tenantId, file, "onboarding-logo"));
            } catch {
                setError(t("wizard.logo.errorUpload"));
            } finally {
                setUploading(false);
            }
        },
        [tenantId, onChange, t],
    );

    return (
        <div className="flex items-center gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
                {logoUrl ? (
                    <Image
                        src={logoUrl}
                        alt={t("wizard.logo.alt")}
                        width={64}
                        height={64}
                        unoptimized
                        className="h-full w-full object-contain"
                    />
                ) : (
                    <ImagePlus className="h-5 w-5 text-muted-foreground" />
                )}
            </div>
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                    <label
                        className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/50",
                            uploading && "pointer-events-none opacity-60",
                        )}
                    >
                        {uploading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <ImagePlus className="h-3.5 w-3.5" />
                        )}
                        {uploading
                            ? t("wizard.logo.uploading")
                            : logoUrl
                              ? t("wizard.logo.replace")
                              : t("wizard.logo.upload")}
                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleUpload}
                            className="hidden"
                        />
                    </label>
                    {logoUrl && !uploading && (
                        <button
                            type="button"
                            onClick={() => onChange(null)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                        >
                            <X className="h-3.5 w-3.5" />
                            {t("wizard.logo.remove")}
                        </button>
                    )}
                </div>
                {error && <p className="text-xs text-rose-600">{error}</p>}
            </div>
        </div>
    );
}

const storeCopyResponseSchema = z.object({
    copy: storeCopySchema.refine((c) => !containsFabricatedClaim(c), "fabricated claim"),
});

/**
 * "In a sentence, what do you sell?" — and the copy written from it.
 *
 * Optional by design: skipping it leaves the niche pack's words in place.
 * Typed in, it is used (Fermi B11): the store text is written from it when
 * the merchant leaves the box, not only when they press the button. The
 * merchant sees the headline and story before creating the store, so
 * nothing is seeded sight-unseen, and every line stays editable afterwards.
 */
function StoreCopyField({
    businessName,
    packId,
    sells,
    onSells,
    copy,
    onCopy,
    onWriting,
    inputCls,
    t,
}: {
    businessName: string;
    packId: string;
    sells: string;
    onSells: (v: string) => void;
    copy: StoreCopy | null;
    onCopy: (c: StoreCopy | null) => void;
    onWriting: (writing: boolean) => void;
    inputCls: string;
    t: TFn;
}) {
    const [writing, setWriting] = useState(false);
    const [failed, setFailed] = useState(false);
    // The description last written from (or discarded), so leaving the box
    // again without a change does not write it a second time.
    const [writtenFrom, setWrittenFrom] = useState<string | null>(null);
    const ready = businessName.trim().length > 0 && sells.trim().length >= 3;

    const write = async () => {
        if (!ready || writing) return;
        setWriting(true);
        onWriting(true);
        setWrittenFrom(sells.trim());
        setFailed(false);
        try {
            // authedFetch carries the session's token.
            const res = await authedFetch("/api/ai/store-copy", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    business_name: businessName.trim(),
                    sells: sells.trim(),
                    pack_id: packId,
                }),
            });
            // The reply is re-validated here, not cast: only copy that passes
            // the same shape + no-invented-claims check may be seeded.
            const body = res.ok ? storeCopyResponseSchema.safeParse(await res.json()) : null;
            if (!body?.success) {
                setFailed(true);
                onCopy(null);
            } else {
                onCopy(body.data.copy);
            }
        } catch (err) {
            // Network failure or a non-JSON reply: the merchant can still
            // create the store with the pack's wording, so it is surfaced
            // as the "couldn't write it" state rather than blocking them.
            console.error("[wizard] store copy request failed", err);
            setFailed(true);
            onCopy(null);
        } finally {
            setWriting(false);
            onWriting(false);
        }
    };

    return (
        <Field label={t("wizard.basics.sells")} hint={t("wizard.basics.sellsHint")}>
            <textarea
                rows={2}
                value={sells}
                onChange={(e) => onSells(e.target.value)}
                onBlur={() => {
                    if (!copy && sells.trim() !== writtenFrom) void write();
                }}
                placeholder={t("wizard.basics.sellsPlaceholder")}
                data-testid="wizard-sells"
                className={`${inputCls} resize-y`}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={write}
                    disabled={!ready || writing}
                    data-testid="wizard-write-copy"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-opacity disabled:opacity-40"
                >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {writing ? t("wizard.basics.writing") : t("wizard.basics.writeCopy")}
                </button>
                {copy && (
                    <span data-testid="wizard-copy-ready" className="text-xs text-emerald-700">
                        {t("wizard.basics.copyReady")}
                    </span>
                )}
                {failed && (
                    <span role="status" data-testid="wizard-copy-failed" className="text-xs text-amber-700">
                        {t("wizard.basics.copyFailed")}
                    </span>
                )}
            </div>
            {copy && (
                <div className="mt-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-3">
                    <p className="text-sm font-semibold text-foreground">{copy.hero.headline.ar}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{copy.hero.sub.ar}</p>
                    <p className="mt-2 text-xs text-muted-foreground">{copy.story.body.ar}</p>
                    <button
                        type="button"
                        onClick={() => onCopy(null)}
                        data-testid="wizard-copy-discard"
                        className="mt-2 text-xs font-semibold text-muted-foreground underline"
                    >
                        {t("wizard.basics.copyDiscard")}
                    </button>
                </div>
            )}
        </Field>
    );
}
