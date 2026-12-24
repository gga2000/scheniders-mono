"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LEAD_SORT_OPTIONS } from "@/lib/lead-sort";
import { useLeadStore, useActiveFilterCount } from "@/store/use-lead-store";
import { useIndustries } from "@/hooks/use-industries";
import { industryLabel } from "@/components/leads/lead-chips";
import { StaleLine } from "@/components/shared/stale-line";
import {
  LEAD_STATUS_CONFIG,
  LEAD_STATUS_UI,
  LEAD_PRIORITY_CONFIG,
  LEAD_TIER_CONFIG,
  PLATFORM_CONFIG,
  type LeadStatus,
  type LeadPriority,
  type LeadTier,
  type LeadSourcePlatform,
} from "@/types/leads";
import { Search, X, Filter, ChevronDown, ArrowUpDown } from "lucide-react";
import { formatCount } from "@/lib/format";

const SELECT =
  "appearance-none pl-3 pr-8 py-1.5 rounded-xl bg-[var(--background)] border border-[var(--card-border)] text-xs text-[var(--foreground)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-foreground/20 transition-shadow";
// Applied (non-default) filter — make it visibly active.
const SELECT_ACTIVE = "border-foreground font-semibold";

export function LeadFilterBar({ actions }: { actions?: ReactNode }) {
  const {
    statusFilter,
    setStatusFilter,
    platformFilter,
    setPlatformFilter,
    priorityFilter,
    setPriorityFilter,
    tierFilter,
    setTierFilter,
    industryFilter,
    setIndustryFilter,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    clearFilters,
  } = useLeadStore();

  const industriesRead = useIndustries();
  const industries = industriesRead.data;
  // Only a list never read says so in the box; a failed refresh keeps the
  // list in the box and says how old it is under the dropdowns.
  const industriesFailed = industriesRead.isError && !industries;
  const filterCount = useActiveFilterCount();

  return (
    <div className="space-y-3">
      {/* Search + dropdowns */}
      <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-3">
        <div className="relative flex-1 lg:min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search leads…"
            className="w-full pl-10 pr-9 py-2 rounded-xl bg-[var(--background)] border border-[var(--card-border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-foreground/20 transition-shadow"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              aria-label="Clear the search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Sort */}
          <div className="relative">
            <ArrowUpDown className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted)] pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className={cn(SELECT, "pl-8")}
              title="Sort leads"
            >
              {LEAD_SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted)] pointer-events-none" />
          </div>

          <span className="hidden lg:block w-px h-5 bg-[var(--card-border)]" />

          {/* Platform */}
          <div className="relative">
            <select
              value={platformFilter ?? ""}
              onChange={(e) =>
                setPlatformFilter((e.target.value || null) as LeadSourcePlatform | null)
              }
              className={cn(SELECT, platformFilter && SELECT_ACTIVE)}
            >
              <option value="">All platforms</option>
              {(Object.entries(PLATFORM_CONFIG) as [LeadSourcePlatform, (typeof PLATFORM_CONFIG)["instagram"]][]).map(
                ([key, config]) => (
                  <option key={key} value={key}>
                    {config.label}
                  </option>
                ),
              )}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted)] pointer-events-none" />
          </div>

          {/* Priority */}
          <div className="relative">
            <select
              value={priorityFilter ?? ""}
              onChange={(e) => setPriorityFilter((e.target.value || null) as LeadPriority | null)}
              className={cn(SELECT, priorityFilter && SELECT_ACTIVE)}
            >
              <option value="">All priorities</option>
              {(Object.entries(LEAD_PRIORITY_CONFIG) as [LeadPriority, (typeof LEAD_PRIORITY_CONFIG)["low"]][]).map(
                ([key, config]) => (
                  <option key={key} value={key}>
                    {config.label}
                  </option>
                ),
              )}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted)] pointer-events-none" />
          </div>

          {/* Tier */}
          <div className="relative">
            <select
              value={tierFilter ?? ""}
              onChange={(e) => setTierFilter((e.target.value || null) as LeadTier | null)}
              className={cn(SELECT, "max-w-[130px]", tierFilter && SELECT_ACTIVE)}
            >
              <option value="">All tiers</option>
              {(Object.entries(LEAD_TIER_CONFIG) as [LeadTier, (typeof LEAD_TIER_CONFIG)["bronze"]][]).map(
                ([key, config]) => (
                  <option key={key} value={key}>
                    {config.label} ({formatCount(config.minFollowers)}+)
                  </option>
                ),
              )}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted)] pointer-events-none" />
          </div>

          {/* Industry */}
          <div className="relative">
            {/* A failed read says so in the box, and opening the box asks again. */}
            <select
              value={industryFilter ?? ""}
              onChange={(e) => setIndustryFilter(e.target.value || null)}
              onFocus={() => {
                if (industriesFailed) void industriesRead.refetch();
              }}
              aria-invalid={industriesFailed || undefined}
              title={industriesFailed ? "Could not load the industries. Open the box to try again." : undefined}
              className={cn(SELECT, "max-w-[190px]", industryFilter && SELECT_ACTIVE, industriesFailed && "text-[var(--ink-red)]")}
            >
              <option value="">{industriesFailed ? "Industries did not load" : "All industries"}</option>
              {/* Switched-off industries last, marked: leads that used one keep it, so staff can still find them. */}
              {[...(industries ?? [])]
                .sort((a, b) => Number(b.is_active) - Number(a.is_active))
                .map((industry) => (
                  <option key={industry.id} value={industry.id}>
                    {industry.is_active ? industryLabel(industry) : `${industryLabel(industry)} (off)`}
                  </option>
                ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted)] pointer-events-none" />
          </div>

          {filterCount > 0 && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--ink-red)] hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
            >
              <Filter className="w-3.5 h-3.5" />
              Clear {filterCount}
            </button>
          )}
        </div>
      </div>
      <StaleLine read={industriesRead} what="the industries" kept="list" className="text-xs" />

      {/* Status Chips */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-[var(--muted)] font-semibold mr-1">
          Status
        </span>
        {(Object.entries(LEAD_STATUS_CONFIG) as [LeadStatus, (typeof LEAD_STATUS_CONFIG)["new"]][]).map(
          ([key, config]) => {
            const active = statusFilter === key;
            const ui = LEAD_STATUS_UI[key];
            return (
              <button
                key={key}
                onClick={() => setStatusFilter(active ? null : key)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all",
                  active ? "shadow-sm scale-[1.02]" : "border-transparent hover:brightness-95",
                )}
                style={
                  active
                    ? { backgroundColor: ui.strong, borderColor: ui.solid, color: ui.solid }
                    : { backgroundColor: ui.soft, color: ui.solid }
                }
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ui.solid }} />
                {config.label}
              </button>
            );
          },
        )}
        {actions && <div className="ml-auto">{actions}</div>}
      </div>
    </div>
  );
}
