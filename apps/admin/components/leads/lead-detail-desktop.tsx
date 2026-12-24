"use client";

import { PlatformChip } from "@/components/leads/lead-chips";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useLeadDetail } from "@/hooks/use-lead-detail";
import { LoadFailure, loadFailureKind } from "@/lib/load-failure";
import { LoadError } from "@/components/shared/load-error";
import { SkeletonRows } from "@/components/shared/kit";
import { StaleLine } from "@/components/shared/stale-line";
import { LEAD_GONE } from "@/lib/lead-update";
import {
  LEAD_STATUS_CONFIG,
  LEAD_STATUS_UI,
  LEAD_PRIORITY_CONFIG,
  LEAD_PRIORITY_UI,
  LEAD_TIER_CONFIG,
  LEAD_TIER_UI,
} from "@/types/leads";
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  Edit3,
  StickyNote,
  Calendar,
  TrendingUp,
  Users,
  Target,
  Store,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LeadActivityTimeline } from "@/components/leads/lead-activity-timeline";
import { LeadFollowUpList } from "@/components/leads/lead-follow-up-list";
import { LeadBuildStoreDialog } from "@/components/leads/lead-build-store-dialog";
import { LeadConvertDialog } from "@/components/leads/lead-convert-dialog";
import { LeadForm } from "@/components/leads/lead-form";
import { leadToFormData, listsAsOpened } from "@/components/leads/lead-form-data";
import { useUpdateLead } from "@/hooks/use-lead-mutations";
import {
  OverviewContent,
  SocialContent,
  CompetitorsContent,
  StoreContent,
  daysBetween,
  SCORE_KEYS,
} from "@/components/leads/lead-detail-tabs";
import { formatCount, formatDay, formatIQD } from "@/lib/format";
import { leadPhone, toIntlIraqi } from "@/components/leads/lead-phone";

// ── Tabs ───────────────────────────────────────────────────────────────

const tabs = ["Overview", "Activity", "Follow-ups", "Social", "Competitors", "Store"] as const;
type Tab = (typeof tabs)[number];

const BUTTON = "flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition-colors";
/** The lead's next step, one per page; every other action is outlined. */
const MAIN_BUTTON = `${BUTTON} bg-foreground text-background hover:bg-foreground/90`;
const OUTLINE_BUTTON = `${BUTTON} border border-[var(--card-border)] text-foreground hover:bg-foreground/5`;

/** The page's shape while the lead is read: header, estimate, four numbers. */
function LeadSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading the lead">
      <div className="flex items-center gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6">
        <div className="h-16 w-16 shrink-0 rounded-2xl bg-foreground/[0.08] motion-safe:animate-pulse" />
        <div className="space-y-2">
          <div className="h-6 w-56 rounded bg-foreground/[0.08] motion-safe:animate-pulse" />
          <div className="h-4 w-32 rounded bg-foreground/[0.06] motion-safe:animate-pulse" />
        </div>
      </div>
      <SkeletonRows count={1} row="h-40" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <SkeletonRows key={i} count={1} row="h-28" />
        ))}
      </div>
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────

export function LeadDetailDesktop() {
  const { id } = useParams<{ id: string }>();
  const pageRead = useLeadDetail(id);
  const { data, isLoading, isError, error, refetch, isFetching } = pageRead;
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  // "Add note" in the header: opens Activity with its note box focused.
  const [noteRequest, setNoteRequest] = useState(0);
  const [buildStoreOpen, setBuildStoreOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [editFormOpen, setEditFormOpen] = useState(false);
  const updateLead = useUpdateLead();

  // Loading
  if (isLoading) {
    return (
      <div className="p-4 md:p-6 space-y-5">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Leads
        </Link>
        <LeadSkeleton />
      </div>
    );
  }

  // Error
  // A lead that does not exist (404) falls through to "not found" below. A
  // failed read again (after a save, or a colleague's clash) keeps the lead
  // and any open form on screen, with a line that says so.
  if (isError && !data && loadFailureKind(error) !== "missing") {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Leads
        </Link>
        <LoadError compact what="this lead" shows="page" error={error} onRetry={() => void refetch()} retrying={isFetching} />
      </div>
    );
  }

  // Not found
  if (!data) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Leads
        </Link>
        <LoadError compact what="this lead" shows="page" error={error ?? new LoadFailure(404, "lead")} onRetry={() => void refetch()} />
      </div>
    );
  }

  const { lead, activities, follow_ups, social_links, competitors } = data;
  const statusCfg = LEAD_STATUS_CONFIG[lead.status];
  const statusUi = LEAD_STATUS_UI[lead.status];
  const priorityCfg = LEAD_PRIORITY_CONFIG[lead.priority];
  const tierCfg = LEAD_TIER_CONFIG[lead.tier];

  const engagementRate =
    ((lead.avg_like_count + lead.avg_comments_count) /
      Math.max(lead.follower_count, 1)) *
    100;

  const phone = lead.contact_via_dm ? null : leadPhone(lead);
  const intlPhone = phone ? toIntlIraqi(phone) : null;
  const daysSinceAdded = daysBetween(lead.created_at);
  // No views and no typed orders: nothing to estimate from, which is not "0 orders a day".
  const hasEstimate = lead.estimated_daily_orders > 0 || lead.estimated_monthly_revenue > 0;
  const estMonthlyOrders = lead.estimated_daily_orders * 30;

  const showBuildStore = !["store_built", "converted"].includes(lead.status);
  const showConvert = ["store_built", "interested"].includes(lead.status);

  return (
    <>
    <div className="p-4 md:p-6 space-y-5">
      {/* ── Back Button ──────────────────────────────────────────── */}
      <Link
        href="/leads"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Leads
      </Link>
      <StaleLine read={pageRead} what="this lead" kept="page" gone={LEAD_GONE} />

      {/* ── Header Card ──────────────────────────────────────────── */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5 md:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          {/* Left: Avatar + name */}
          <div className="flex min-w-0 items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-foreground/10 flex items-center justify-center text-foreground font-bold text-2xl shrink-0">
              {lead.merchant_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="name-dir text-xl md:text-2xl font-bold text-[var(--foreground)]">
                {lead.merchant_name}
              </h1>
              {lead.management_name && (
                <p className="name-dir text-sm text-[var(--muted)] mt-0.5">
                  {lead.management_name}
                </p>
              )}
              <div className="flex items-center gap-2 mt-2">
                <PlatformChip platform={lead.platform} />
              </div>
            </div>
          </div>

          {/* Right: Badges + actions */}
          <div className="flex flex-col items-start lg:max-w-[70%] lg:shrink-0 lg:items-end gap-3">
            {/* Badge row */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Tier */}
              <span
                className="px-2.5 py-1 rounded-lg text-xs font-bold"
                style={{ backgroundColor: LEAD_TIER_UI[lead.tier].soft, color: LEAD_TIER_UI[lead.tier].solid }}
              >
                {tierCfg.label}
              </span>

              {/* Priority */}
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-foreground/[0.06] text-[var(--foreground)]">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: LEAD_PRIORITY_UI[lead.priority] }}
                />
                {priorityCfg.label}
              </span>

              {/* Status */}
              <span
                className="px-3 py-1 rounded-full text-xs font-bold"
                style={{ backgroundColor: statusUi.soft, color: statusUi.solid }}
              >
                {statusCfg.label}
              </span>

              {/* Lead Score Circle */}
              <div className="relative w-10 h-10">
                <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18" cy="18" r="15"
                    fill="none"
                    stroke="var(--card-border)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18" cy="18" r="15"
                    fill="none"
                    stroke="var(--foreground)"
                    strokeWidth="3"
                    strokeDasharray={`${(lead.lead_score / 100) * 94.25} 94.25`}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[var(--foreground)]">
                  {lead.lead_score}
                </span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              {phone && (
                <a href={`tel:${phone}`} className={OUTLINE_BUTTON} title={`Call ${phone}`}>
                  <Phone className="w-3.5 h-3.5" />
                  Call
                  <span className="font-medium tabular-nums">{phone}</span>
                </a>
              )}
              {intlPhone && (
                <a href={`https://wa.me/${intlPhone}`} target="_blank" rel="noopener noreferrer" className={OUTLINE_BUTTON}>
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              )}
              {showBuildStore && (
                <button
                  onClick={() => setBuildStoreOpen(true)}
                  className={showConvert ? OUTLINE_BUTTON : MAIN_BUTTON}
                >
                  <Store className="w-3.5 h-3.5" />
                  Build store
                </button>
              )}
              {showConvert && (
                <button
                  onClick={() => setConvertOpen(true)}
                  className={MAIN_BUTTON}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Convert
                </button>
              )}
              <button
                onClick={() => setEditFormOpen(true)}
                className={OUTLINE_BUTTON}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("Activity");
                  setNoteRequest((n) => n + 1);
                }}
                className={OUTLINE_BUTTON}
              >
                <StickyNote className="w-3.5 h-3.5" />
                Add note
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Prediction Card ──────────────────────────────────────── */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[var(--muted)] mb-2">
              Their sales, estimated
            </p>
            {hasEstimate ? (
              <>
                <p className="text-3xl font-bold text-[var(--foreground)]">
                  ~{lead.estimated_daily_orders} orders a day
                </p>
                <p className="text-base text-[var(--muted)] mt-1">
                  ~{formatCount(estMonthlyOrders)} orders a month
                </p>
                <p className="text-base font-semibold text-[var(--foreground)] mt-1">
                  ~{formatIQD(lead.estimated_monthly_revenue)} in sales a month
                </p>
              </>
            ) : (
              <p className="text-sm text-[var(--foreground)]">No estimate yet. Add their average views, or their orders a day, with Edit.</p>
            )}
          </div>
          {hasEstimate && (
          <div className="bg-foreground/[0.04] rounded-xl px-4 py-3 text-sm text-[var(--muted)]">
            <p className="font-semibold text-[var(--foreground)] mb-1">Where it comes from</p>
            {lead.avg_order_count > 0 ? (
              <p>Typed by hand: {formatCount(lead.avg_order_count)} orders a day</p>
            ) : (
              <p>From {formatCount(lead.avg_view_count)} views: 1 order for every 10,000</p>
            )}
          </div>
          )}
        </div>
      </div>

      {/* ── Quick Stats Row ──────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Lead Score */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-[var(--muted)] mb-2">
            <Target className="w-4 h-4" />
            <span className="text-xs font-semibold">Score</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15" fill="none" stroke="var(--card-border)" strokeWidth="2.5" />
                <circle
                  cx="18" cy="18" r="15" fill="none"
                  stroke="var(--foreground)" strokeWidth="2.5"
                  strokeDasharray={`${(lead.lead_score / 100) * 94.25} 94.25`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-[var(--foreground)]">
                {lead.lead_score}
              </span>
            </div>
            <span className="text-xs text-[var(--muted)]">/ 100</span>
          </div>
        </div>

        {/* Followers */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-[var(--muted)] mb-2">
            <Users className="w-4 h-4" />
            <span className="text-xs font-semibold">Followers</span>
          </div>
          <p className="text-xl font-bold text-[var(--foreground)]">
            {formatCount(lead.follower_count)}
          </p>
          <span className="mt-1 inline-block text-xs text-[var(--muted)]">{tierCfg.label} by followers</span>
        </div>

        {/* Engagement Rate */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-[var(--muted)] mb-2">
            <TrendingUp className="w-4 h-4" />
            <span className="text-xs font-semibold">Engagement</span>
          </div>
          <p className="text-xl font-bold text-[var(--foreground)]">
            {engagementRate.toFixed(1)}%
          </p>
          <span className="text-xs text-[var(--muted)] mt-1 inline-block">
            Likes and comments for every 100 followers
          </span>
        </div>

        {/* Days since added */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-[var(--muted)] mb-2">
            <Calendar className="w-4 h-4" />
            <span className="text-xs font-semibold">Days since added</span>
          </div>
          <p className="text-xl font-bold text-[var(--foreground)]">
            {daysSinceAdded}
          </p>
          <span className="text-xs text-[var(--muted)] mt-1 inline-block">
            Since {formatDay(lead.created_at)}
          </span>
        </div>
      </div>

      {/* ── Score Breakdown ──────────────────────────────────────── */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4">What the score is made of</h3>
        <div className="space-y-3">
          {SCORE_KEYS.map(({ key, label }) => {
            const value = lead.score_breakdown?.[key] ?? 0;
            return (
              <div key={key} className="flex items-center gap-3">
                <span className="text-xs text-[var(--muted)] w-28 shrink-0">{label}</span>
                <div className="flex-1 h-2 rounded-full bg-foreground/[0.06] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${value}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="h-full rounded-full bg-foreground/75"
                  />
                </div>
                <span className="text-xs font-bold text-[var(--foreground)] w-8 text-right">
                  {value}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Tab Navigation ───────────────────────────────────────── */}
      <div className="flex gap-1 border-b border-[var(--card-border)]">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => {
              setActiveTab(tab);
              setNoteRequest(0);
            }}
            className={cn(
              "px-4 py-2.5 text-sm font-semibold transition-colors relative",
              activeTab === tab
                ? "text-[var(--foreground)]"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            )}
          >
            {tab}
            {activeTab === tab && (
              <motion.div
                layoutId="lead-tab-underline"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground"
                transition={{ duration: 0.2 }}
              />
            )}
          </button>
        ))}
      </div>

      {/* ── Tab Content ──────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === "Overview" && <OverviewContent lead={lead} />}
          {activeTab === "Activity" && (
            <LeadActivityTimeline activities={activities} leadId={lead.id} noteRequest={noteRequest} />
          )}
          {activeTab === "Follow-ups" && (
            <LeadFollowUpList followUps={follow_ups} leadId={lead.id} />
          )}
          {activeTab === "Social" && (
            <SocialContent socialLinks={social_links} />
          )}
          {activeTab === "Competitors" && (
            <CompetitorsContent competitors={competitors} />
          )}
          {activeTab === "Store" && (
            <StoreContent lead={lead} onBuildStore={showBuildStore ? () => setBuildStoreOpen(true) : undefined} />
          )}
        </motion.div>
      </AnimatePresence>

    </div>

      {/* Fixed layers stay outside the spaced column: its gap would lift them off the screen's edge. */}
      {/* ── Dialogs ─────────────────────────────────────────────── */}
      <LeadBuildStoreDialog
        isOpen={buildStoreOpen}
        onClose={() => setBuildStoreOpen(false)}
        lead={lead}
      />
      <LeadConvertDialog
        isOpen={convertOpen}
        onClose={() => setConvertOpen(false)}
        lead={lead}
      />
      <LeadForm
        open={editFormOpen}
        onOpenChange={setEditFormOpen}
        onSubmit={(_, changes, opened) =>
          // Only the fields this person changed: a colleague's edit since the form opened stays.
          // A list is sent whole, so it goes with the copy it was changed from.
          Object.keys(changes).length === 0
            ? "unchanged"
            : updateLead.mutateAsync({ id: lead.id, data: changes, was: listsAsOpened(opened, changes) }).then(() => true)
        }
        initialData={leadToFormData(lead)}
      />
    </>
  );
}
