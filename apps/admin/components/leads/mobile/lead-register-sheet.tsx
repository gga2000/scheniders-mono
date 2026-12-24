"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatCount, formatIQD } from "@/lib/format";
import type { LeadFormData, LeadSourcePlatform } from "@/types/leads";
import { PLATFORM_CONFIG } from "@/types/leads";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import {
  Sparkles,
  Loader2,
  Search,
  AlertCircle,
  Check,
  MessageCircle,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  Globe,
  Plus,
  Trash2,
  Building2,
  Settings2,
  Tag,
  UserPlus,
  Instagram,
  Facebook,
  Youtube,
  Twitter,
  Linkedin,
  Music2,
  Ghost,
  Phone,
  MoreHorizontal,
  type LucideIcon,
} from "lucide-react";
import { BottomSheet } from "./bottom-sheet";
import { normalizeIraqiPhone } from "../lead-phone";
import { useCan } from "@/hooks/use-admin-auth";
import { LeadIndustryManager } from "../lead-industry-manager";
import {
  useLeadFormController,
  ANALYZABLE_PLATFORMS,
  type LeadFormDraftSave,
  type LeadFormSubmitResult,
} from "../use-lead-form-controller";

interface LeadRegisterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * `changes`: only the fields that differ from the form as it opened (what an
   * edit sends); `opened`: the form as it opened. Resolve "unchanged" when
   * there was nothing to send.
   */
  onSubmit: (data: LeadFormData, changes: Partial<LeadFormData>, opened: LeadFormData) => Promise<LeadFormSubmitResult>;
  initialData?: Partial<LeadFormData>;
  /**
   * If provided, closing the sheet (swipe / tap-outside / back) with unsaved
   * content auto-saves the in-progress lead as a draft instead of losing it.
   */
  onSaveDraft?: LeadFormDraftSave;
}

const PLATFORM_ICONS: Record<LeadSourcePlatform, LucideIcon> = {
  instagram: Instagram,
  facebook: Facebook,
  tiktok: Music2,
  snapchat: Ghost,
  youtube: Youtube,
  twitter: Twitter,
  linkedin: Linkedin,
  website: Globe,
  referral: UserPlus,
  cold_call: Phone,
  other: MoreHorizontal,
};

// Touch-first: h-11 instead of h-10
const FIELD =
  "w-full h-11 px-3.5 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20 focus:border-[var(--primary)]/40 transition-shadow";
const LABEL = "block text-xs font-medium text-[var(--muted)] mb-1.5";

export function LeadRegisterSheet({
  open,
  onOpenChange,
  onSubmit,
  initialData,
  onSaveDraft,
}: LeadRegisterSheetProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [industryMgrOpen, setIndustryMgrOpen] = useState(false);
  // The industry list is a settings write (update_settings): support staff
  // got a bare "Forbidden" at every step, so the link is not shown to them,
  // as on the Settings page.
  const canManageIndustries = useCan()("update_settings");
  const [showIndustryDetail, setShowIndustryDetail] = useState(false);

  const {
    form,
    errors,
    submitting,
    isEdit,
    industries,
    nameRef,
    analyzeHandle,
    setAnalyzeHandle,
    isAnalyzing,
    analyzeError,
    setAnalyzeError,
    analyzeSuccess,
    setAnalyzeSuccess,
    estimatedDailyOrders,
    estimatedMonthlyRevenue,
    isOrdersOverride,
    hasPrediction,
    saveDraftOnClose,
    update,
    handleAnalyze,
    addPhone,
    removePhone,
    updatePhone,
    addBranch,
    removeBranch,
    updateBranch,
    addBranchPhone,
    removeBranchPhone,
    updateBranchPhone,
    submit,
  } = useLeadFormController({
    open,
    onSubmit,
    initialData,
    onClose: () => onOpenChange(false),
  });

  const PlatformIcon = PLATFORM_ICONS[form.platform];

  // Closing the sheet (swipe / tap-outside / back) with unsaved content saves a
  // draft rather than discarding — there's no explicit discard button on mobile.
  const handleSheetClose = (v: boolean) => {
    if (!v && submitting) return;
    if (!v) saveDraftOnClose(onSaveDraft);
    onOpenChange(v);
  };

  const footer = (
    <div className="flex items-center gap-2">
      {!isEdit && (
        <button
          type="button"
          onClick={() => submit(true)}
          disabled={submitting}
          className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[var(--foreground)] bg-[var(--card-bg)] border border-[var(--card-border)] hover:brightness-105 transition-all disabled:opacity-50 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Save &amp; New
        </button>
      )}
      <button
        type="button"
        onClick={() => submit(false)}
        disabled={submitting}
        className={cn(
          "flex flex-1 items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm",
          "bg-foreground text-background hover:opacity-90",
          submitting && "opacity-70 cursor-not-allowed",
        )}
      >
        {submitting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <UserPlus className="w-4 h-4" />
        )}
        {submitting ? "Saving…" : isEdit ? "Save Changes" : "Add Lead"}
      </button>
    </div>
  );

  return (
    <>
    <BottomSheet
      open={open}
      onOpenChange={handleSheetClose}
      fullHeight
      title={isEdit ? "Edit Lead" : "Add Lead"}
      footer={footer}
    >
      <div className="space-y-4 pt-1">
        {/* 1. Analyze hero — Instagram only */}
        {ANALYZABLE_PLATFORMS.has(form.platform) && (
          <div className="rounded-xl border border-dashed border-[#A78BFA]/40 bg-[#A78BFA]/[0.05] p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span className="text-xs font-bold text-[#A78BFA] uppercase tracking-wider">
                Auto-fill from {PLATFORM_CONFIG[form.platform].label}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={analyzeHandle}
                onChange={(e) => {
                  setAnalyzeHandle(e.target.value);
                  setAnalyzeError(null);
                  setAnalyzeSuccess(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAnalyze();
                  }
                }}
                className={cn(FIELD, "flex-1")}
                placeholder="@username or profile URL"
                disabled={isAnalyzing}
              />
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={isAnalyzing || !analyzeHandle.trim()}
                className={cn(
                  "flex items-center gap-2 px-4 h-11 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
                  "bg-foreground text-background hover:opacity-90",
                  (isAnalyzing || !analyzeHandle.trim()) && "opacity-50 cursor-not-allowed",
                )}
              >
                {isAnalyzing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {isAnalyzing ? "Analyzing…" : "Analyze"}
              </button>
            </div>
            {analyzeError && (
              <p className="text-xs text-[var(--ink-red)] font-medium flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {analyzeError}
              </p>
            )}
            {analyzeSuccess && (
              <p className="text-xs text-[var(--ink-green)] font-medium flex items-center gap-1">
                <Check className="w-3 h-3" /> Profile loaded — fields below were auto-filled.
              </p>
            )}
          </div>
        )}

        {/* 2. Merchant name */}
        <div>
          <label htmlFor="register-name" className={LABEL}>
            Merchant Name <span className="text-[var(--ink-red)]">*</span>
          </label>
          <input
            id="register-name"
            ref={nameRef}
            type="text"
            value={form.merchant_name}
            onChange={(e) => update("merchant_name", e.target.value)}
            className={cn(FIELD, errors.merchant_name && "field-error animate-shake")}
            data-error={!!errors.merchant_name}
            placeholder="e.g. عالم القلعة"
          />
          {errors.merchant_name && (
            <p className="field-error-text">
              <AlertCircle className="w-3 h-3" /> {errors.merchant_name}
            </p>
          )}
        </div>

        {/* 3. Platform + Followers */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="register-platform" className={LABEL}>Platform</label>
            <div className="relative">
              <span
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: PLATFORM_CONFIG[form.platform].color }}
              >
                <PlatformIcon className="w-4 h-4" />
              </span>
              <select
                id="register-platform"
                value={form.platform}
                onChange={(e) => update("platform", e.target.value as LeadSourcePlatform)}
                className={cn(FIELD, "appearance-none pl-9 pr-9 cursor-pointer")}
              >
                {(
                  Object.entries(PLATFORM_CONFIG) as [
                    LeadSourcePlatform,
                    (typeof PLATFORM_CONFIG)["instagram"],
                  ][]
                ).map(([key, config]) => (
                  <option key={key} value={key}>
                    {config.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)] pointer-events-none" />
            </div>
          </div>
          <div>
            <label htmlFor="register-followers" className={LABEL}>Followers</label>
            <input
              id="register-followers"
              type="number"
              min={0}
              value={form.follower_count || ""}
              onChange={(e) => update("follower_count", Number(e.target.value) || 0)}
              className={cn(FIELD, "font-mono")}
              placeholder="0"
            />
          </div>
        </div>

        {/* 4. Phone with DMs only pill */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="register-phone" className={cn(LABEL, "mb-0")}>Phone</label>
            <button
              type="button"
              onClick={() => update("contact_via_dm", !form.contact_via_dm)}
              aria-pressed={form.contact_via_dm}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold transition-all",
                form.contact_via_dm
                  ? "border-[#A78BFA]/50 bg-[#A78BFA]/10 text-[#A78BFA]"
                  : "border-[var(--card-border)] text-[var(--muted)] hover:text-[var(--foreground)] hover:border-[var(--muted)]/40",
              )}
            >
              <MessageCircle className="w-3 h-3" />
              DMs only
            </button>
          </div>
          {form.contact_via_dm ? (
            <div
              className={cn(
                FIELD,
                "flex items-center gap-2 text-[var(--muted)] cursor-default select-none",
              )}
            >
              <MessageCircle className="w-4 h-4 text-[#A78BFA] shrink-0" />
              Direct messages only
            </div>
          ) : (
            <>
              <input
                id="register-phone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={form.page_phone}
                onChange={(e) => update("page_phone", e.target.value)}
                className={cn(FIELD, "font-mono", errors.page_phone && "field-error animate-shake")}
                data-error={!!errors.page_phone}
                placeholder="07XXXXXXXXX"
              />
              {errors.page_phone && (
                <p className="field-error-text">
                  <AlertCircle className="w-3 h-3" /> {errors.page_phone}
                </p>
              )}
            </>
          )}
        </div>

        {/* 5. Collapsible "More details" */}
        <div>
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)] transition-colors w-full py-1"
          >
            {moreOpen ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            More details
          </button>

          {moreOpen && (
            <div className="space-y-4 mt-3">
              {/* Industry + inline management + optional niche detail */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="register-industry" className={cn(LABEL, "mb-0")}>Industry</label>
                  {canManageIndustries && (
                    <button
                      type="button"
                      onClick={() => setIndustryMgrOpen(true)}
                      className="flex items-center gap-1 text-xs font-medium text-[var(--ink-blue)] hover:underline"
                    >
                      <Settings2 className="w-3 h-3" /> Manage
                    </button>
                  )}
                </div>
                <div className="relative">
                  <select
                    id="register-industry"
                    value={form.industry_id ?? ""}
                    onChange={(e) => update("industry_id", e.target.value || null)}
                    className={cn(FIELD, "appearance-none pr-9 cursor-pointer")}
                  >
                    <option value="">Select industry</option>
                    {(industries ?? [])
                      .filter((i) => i.is_active)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name_ar || i.name}
                        </option>
                      ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)] pointer-events-none" />
                </div>
                {showIndustryDetail || form.industry_detail ? (
                  <div className="relative mt-2">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-blue)] pointer-events-none">
                      <Tag className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      value={form.industry_detail}
                      onChange={(e) => update("industry_detail", e.target.value)}
                      className={cn(FIELD, "pl-9")}
                      placeholder="Specify the niche — e.g. herbs"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowIndustryDetail(true)}
                    className="mt-2 flex items-center gap-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
                  >
                    <Plus className="w-3 h-3" /> Specify the niche
                  </button>
                )}
              </div>

              {/* Platform URL */}
              <div>
                <label htmlFor="register-platform-url" className={LABEL}>Platform URL</label>
                <input
                  id="register-platform-url"
                  type="url"
                  dir="ltr"
                  value={form.platform_url}
                  onChange={(e) => update("platform_url", e.target.value)}
                  className={FIELD}
                  placeholder="https://…"
                />
              </div>

              {/* Posts */}
              <div>
                <label htmlFor="register-posts" className={LABEL}>Posts</label>
                <input
                  id="register-posts"
                  type="number"
                  min={0}
                  value={form.post_count || ""}
                  onChange={(e) => update("post_count", Number(e.target.value) || 0)}
                  className={cn(FIELD, "font-mono")}
                  placeholder="0"
                />
              </div>

              {/* Management name */}
              <div>
                <label htmlFor="register-management-name" className={LABEL}>Management Name</label>
                <input
                  id="register-management-name"
                  type="text"
                  value={form.management_name}
                  onChange={(e) => update("management_name", e.target.value)}
                  className={FIELD}
                  placeholder="Owner / Manager"
                />
              </div>

              {/* Additional phone numbers — hidden for DM-only pages */}
              {!form.contact_via_dm && (
                <div role="group" aria-labelledby="register-numbers">
                  <div className="flex items-center justify-between mb-1.5">
                    <span id="register-numbers" className={cn(LABEL, "mb-0")}>Additional Numbers</span>
                    {form.phone_numbers.length < 3 && (
                      <button
                        type="button"
                        onClick={addPhone}
                        className="flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Add
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {form.phone_numbers.map((phone, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <input
                          type="text"
                          value={phone.title}
                          onChange={(e) => updatePhone(idx, "title", e.target.value)}
                          className={cn(FIELD, "w-1/3")}
                          placeholder="Label"
                        />
                        <div className="flex-1">
                          <input
                            type="tel"
                            inputMode="tel"
                            dir="ltr"
                            value={phone.number}
                            onChange={(e) => updatePhone(idx, "number", e.target.value)}
                            onBlur={() =>
                              phone.number && updatePhone(idx, "number", normalizeIraqiPhone(phone.number))
                            }
                            className={cn(
                              FIELD,
                              "font-mono",
                              errors[`phone_${idx}`] && "field-error animate-shake",
                            )}
                            data-error={!!errors[`phone_${idx}`]}
                            placeholder="07XXXXXXXXX"
                          />
                          {errors[`phone_${idx}`] && (
                            <p className="field-error-text">
                              <AlertCircle className="w-3 h-3" /> {errors[`phone_${idx}`]}
                            </p>
                          )}
                        </div>
                        {form.phone_numbers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePhone(idx)}
                            aria-label="Remove number"
                            className="w-11 h-11 shrink-0 rounded-lg flex items-center justify-center text-[var(--ink-red)] hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Audience metrics 2-col */}
              <div role="group" aria-labelledby="register-audience">
                <span id="register-audience" className={LABEL}>Audience Metrics</span>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      ["avg_view_count", "Avg Views"],
                      ["avg_like_count", "Avg Likes"],
                      ["avg_comments_count", "Avg Comments"],
                      ["avg_order_count", "Avg Orders / Day"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label htmlFor={`register-${key}`} className={LABEL}>{label}</label>
                      <input
                        id={`register-${key}`}
                        type="number"
                        min={0}
                        value={form[key] || ""}
                        onChange={(e) => update(key, Number(e.target.value) || 0)}
                        className={cn(
                          FIELD,
                          "font-mono",
                          key === "avg_order_count" && isOrdersOverride && "border-emerald-400/60",
                        )}
                        placeholder="0"
                      />
                      {key === "avg_order_count" && (
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          Overrides the views-based forecast
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Order Prediction card */}
              {hasPrediction && (
                <div className="rounded-xl bg-emerald-500/5 border border-emerald-200 dark:border-emerald-500/20 p-3.5">
                  <div className="flex items-center gap-2 mb-2.5">
                    <TrendingUp className="w-3.5 h-3.5 text-[var(--ink-green)]" />
                    <span className="text-xs font-bold text-[var(--ink-green)] uppercase tracking-wider">
                      Order Prediction
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      [formatCount(estimatedDailyOrders), "orders/day"],
                      [formatCount(estimatedDailyOrders * 30), "orders/month"],
                      [formatIQD(estimatedMonthlyRevenue), "per month"],
                    ].map(([value, label]) => (
                      <div key={label}>
                        <div className="text-xl font-black text-[var(--ink-green)] tabular-nums break-all">
                          {value}
                        </div>
                        <div className="text-xs text-[var(--ink-green)]">
                          {label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Handle / username */}
              <div>
                <label htmlFor="register-handle" className={LABEL}>Handle</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[var(--muted)] pointer-events-none">
                    @
                  </span>
                  <input
                    id="register-handle"
                    type="text"
                    dir="ltr"
                    value={form.handle}
                    onChange={(e) => update("handle", e.target.value)}
                    className={cn(FIELD, "pl-7")}
                    placeholder="username"
                  />
                </div>
              </div>

              {/* Website */}
              <div>
                <label htmlFor="register-website" className={LABEL}>Website</label>
                <input
                  id="register-website"
                  type="url"
                  dir="ltr"
                  value={form.website_url}
                  onChange={(e) => update("website_url", e.target.value)}
                  className={FIELD}
                  placeholder="https://yourshop.com"
                />
              </div>

              {/* Email */}
              <div>
                <label htmlFor="register-email" className={LABEL}>Email</label>
                <input
                  id="register-email"
                  type="email"
                  inputMode="email"
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  className={cn(FIELD, errors.email && "field-error animate-shake")}
                  data-error={!!errors.email}
                  placeholder="shop@example.com"
                />
                {errors.email && (
                  <p className="field-error-text">
                    <AlertCircle className="w-3 h-3" /> {errors.email}
                  </p>
                )}
              </div>

              {/* Location & branches with Online shop only pill */}
              <div role="group" aria-labelledby="register-location">
                <div className="flex items-center justify-between mb-1.5">
                  <span id="register-location" className={cn(LABEL, "mb-0")}>Location</span>
                  <button
                    type="button"
                    onClick={() => update("is_online_only", !form.is_online_only)}
                    aria-pressed={form.is_online_only}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold transition-all",
                      form.is_online_only
                        ? "border-[#A78BFA]/50 bg-[#A78BFA]/10 text-[#A78BFA]"
                        : "border-[var(--card-border)] text-[var(--muted)] hover:text-[var(--foreground)] hover:border-[var(--muted)]/40",
                    )}
                  >
                    <Globe className="w-3 h-3" />
                    Online shop only
                  </button>
                </div>
                {form.is_online_only ? (
                  <div
                    className={cn(
                      FIELD,
                      "flex items-center gap-2 text-[var(--muted)] cursor-default select-none",
                    )}
                  >
                    <Globe className="w-4 h-4 text-[#A78BFA] shrink-0" />
                    No physical location
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="register-governorate" className={LABEL}>Governorate</label>
                        <div className="relative">
                          <select
                            id="register-governorate"
                            value={form.governorate_code}
                            onChange={(e) => update("governorate_code", e.target.value)}
                            className={cn(FIELD, "appearance-none pr-9 cursor-pointer")}
                          >
                            <option value="">Select</option>
                            {IRAQ_GOVERNORATES.map((g) => (
                              <option key={g.code} value={g.code}>
                                {g.name} — {g.name_en}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)] pointer-events-none" />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="register-city" className={LABEL}>City / Area</label>
                        <input
                          id="register-city"
                          type="text"
                          value={form.city}
                          onChange={(e) => update("city", e.target.value)}
                          className={FIELD}
                          placeholder="e.g. Amarah"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="register-address" className={LABEL}>Address</label>
                      <textarea
                        id="register-address"
                        value={form.address}
                        onChange={(e) => update("address", e.target.value)}
                        className={cn(FIELD, "h-auto py-2.5 resize-none")}
                        rows={2}
                        placeholder="Full address (optional)"
                      />
                    </div>

                    {/* Branches — additional physical locations, each with its own phone(s) */}
                    <div role="group" aria-labelledby="register-branches">
                      <div className="flex items-center justify-between mb-1.5">
                        <span id="register-branches" className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                          <Building2 className="w-3 h-3" /> Branches
                        </span>
                        <button
                          type="button"
                          onClick={addBranch}
                          className="flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline"
                        >
                          <Plus className="w-3 h-3" /> Add branch
                        </button>
                      </div>

                      {form.branches.length === 0 ? (
                        <p className="text-xs text-[var(--muted)] italic">
                          Single location — the fields above are the main branch. Add more for
                          multi-branch stores.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {form.branches.map((branch, bi) => (
                            <div
                              key={bi}
                              className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)]/40 p-3 space-y-2.5"
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={branch.name}
                                  onChange={(e) => updateBranch(bi, "name", e.target.value)}
                                  className={cn(FIELD, "flex-1")}
                                  placeholder="Branch name (e.g. Mansour)"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeBranch(bi)}
                                  className="w-11 h-11 shrink-0 rounded-lg flex items-center justify-center text-[var(--ink-red)] hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                                  title="Remove branch"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={branch.city}
                                  onChange={(e) => updateBranch(bi, "city", e.target.value)}
                                  className={FIELD}
                                  placeholder="City"
                                />
                                <input
                                  type="text"
                                  value={branch.address}
                                  onChange={(e) => updateBranch(bi, "address", e.target.value)}
                                  className={FIELD}
                                  placeholder="Address (optional)"
                                />
                              </div>

                              <div className="space-y-1.5">
                                {branch.phones.map((phone, pi) => {
                                  const errKey = `branch_${bi}_phone_${pi}`;
                                  return (
                                    <div key={pi} className="flex items-start gap-2">
                                      <input
                                        type="text"
                                        value={phone.title}
                                        onChange={(e) => updateBranchPhone(bi, pi, "title", e.target.value)}
                                        className={cn(FIELD, "w-1/3")}
                                        placeholder="Label"
                                      />
                                      <div className="flex-1">
                                        <input
                                          type="tel"
                                          inputMode="tel"
                                          dir="ltr"
                                          value={phone.number}
                                          onChange={(e) => updateBranchPhone(bi, pi, "number", e.target.value)}
                                          onBlur={() =>
                                            phone.number &&
                                            updateBranchPhone(bi, pi, "number", normalizeIraqiPhone(phone.number))
                                          }
                                          className={cn(
                                            FIELD,
                                            "font-mono",
                                            errors[errKey] && "field-error animate-shake",
                                          )}
                                          data-error={!!errors[errKey]}
                                          placeholder="07XXXXXXXXX"
                                        />
                                        {errors[errKey] && (
                                          <p className="field-error-text">
                                            <AlertCircle className="w-3 h-3" /> {errors[errKey]}
                                          </p>
                                        )}
                                      </div>
                                      {branch.phones.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => removeBranchPhone(bi, pi)}
                                          aria-label="Remove number"
                                          className="w-11 h-11 shrink-0 rounded-lg flex items-center justify-center text-[var(--ink-red)] hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                                {branch.phones.length < 3 && (
                                  <button
                                    type="button"
                                    onClick={() => addBranchPhone(bi)}
                                    className="flex items-center gap-1 text-xs font-medium text-[#A78BFA] hover:underline"
                                  >
                                    <Plus className="w-3 h-3" /> Add number
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label htmlFor="register-notes" className={LABEL}>Notes</label>
                <textarea
                  id="register-notes"
                  value={form.management_info}
                  onChange={(e) => update("management_info", e.target.value)}
                  className={cn(FIELD, "h-auto py-2.5 resize-none")}
                  rows={3}
                  placeholder="Additional management details…"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
    {canManageIndustries && (
      <LeadIndustryManager
        isOpen={industryMgrOpen}
        onClose={() => setIndustryMgrOpen(false)}
      />
    )}
    </>
  );
}
