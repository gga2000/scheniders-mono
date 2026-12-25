"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useLeadDetail } from "@/hooks/use-lead-detail";
import { LoadFailure, loadFailureKind } from "@/lib/load-failure";
import { LoadError } from "@/components/shared/load-error";
import { SkeletonRows } from "@/components/shared/kit";
import { StaleLine } from "@/components/shared/stale-line";
import { LEAD_GONE } from "@/lib/lead-update";
import { LEAD_TIER_CONFIG } from "@/types/leads";
import { ArrowLeft, Calendar, TrendingUp, Users } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LeadHeaderCard } from "@/components/leads/lead-header-card";
import { LeadNextStepCard } from "@/components/leads/lead-next-step-card";
import { LeadLastTouches } from "@/components/leads/lead-last-touches";
import { LeadScoreLine } from "@/components/leads/lead-score-line";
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
} from "@/components/leads/lead-detail-tabs";
import { formatCount, formatDay, formatIQD } from "@/lib/format";

// ── Tabs ───────────────────────────────────────────────────────────────

const tabs = ["Overview", "Activity", "Follow-ups", "Social", "Competitors", "Store"] as const;
type Tab = (typeof tabs)[number];

/** The page's shape while the lead is read: who, next step beside the last touches, the score line, the estimate. */
function LeadSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading the lead">
      <div className="flex items-center gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5">
        <div className="h-14 w-14 shrink-0 rounded-2xl bg-foreground/[0.08] motion-safe:animate-pulse" />
        <div className="space-y-2">
          <div className="h-6 w-56 rounded bg-foreground/[0.08] motion-safe:animate-pulse" />
          <div className="h-4 w-32 rounded bg-foreground/[0.06] motion-safe:animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SkeletonRows count={1} row="h-[214px]" />
        <SkeletonRows count={1} row="h-[214px]" />
      </div>
      <SkeletonRows count={1} row="h-[46px]" />
      <SkeletonRows count={1} row="h-40" />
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
  const tabsRef = useRef<HTMLDivElement>(null);
  // From a card on top: the tab opens, and comes into view under the fold.
  const showTab = (tab: Tab) => {
    setActiveTab(tab);
    setNoteRequest(0);
    tabsRef.current?.scrollIntoView({ block: "start" });
  };

  // Loading
  if (isLoading) {
    return (
      <div className="p-4 md:p-6 space-y-4">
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
  const tierCfg = LEAD_TIER_CONFIG[lead.tier];

  const engagementRate =
    ((lead.avg_like_count + lead.avg_comments_count) /
      Math.max(lead.follower_count, 1)) *
    100;

  const daysSinceAdded = daysBetween(lead.created_at);
  // No views and no typed orders: nothing to estimate from, which is not "0 orders a day".
  const hasEstimate = lead.estimated_daily_orders > 0 || lead.estimated_monthly_revenue > 0;
  const estMonthlyOrders = lead.estimated_daily_orders * 30;

  const showBuildStore = !["store_built", "converted"].includes(lead.status);
  const showConvert = ["store_built", "interested"].includes(lead.status);

  return (
    <>
    <div className="p-4 md:p-6 space-y-4">
      {/* ── Back Button ──────────────────────────────────────────── */}
      <Link
        href="/leads"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Leads
      </Link>
      <StaleLine read={pageRead} what="this lead" kept="page" gone={LEAD_GONE} />

      {/* ── First screen: who, how to reach them, what is next, what happened last ── */}
      <LeadHeaderCard
        lead={lead}
        onEdit={() => setEditFormOpen(true)}
        onAddNote={() => {
          setActiveTab("Activity");
          setNoteRequest((n) => n + 1);
        }}
        onBuildStore={showBuildStore ? () => setBuildStoreOpen(true) : undefined}
        onConvert={showConvert ? () => setConvertOpen(true) : undefined}
      />
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <LeadNextStepCard key={lead.id} leadId={lead.id} followUps={follow_ups} onSeeAll={() => showTab("Follow-ups")} />
        <LeadLastTouches lead={lead} activities={activities} onSeeAll={() => showTab("Activity")} />
      </div>
      <LeadScoreLine lead={lead} />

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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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

      {/* ── Tab Navigation ───────────────────────────────────────── */}
      <div ref={tabsRef} className="flex scroll-mt-4 gap-1 border-b border-[var(--card-border)]">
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
