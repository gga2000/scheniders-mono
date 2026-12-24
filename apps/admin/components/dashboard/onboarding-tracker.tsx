"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Check, X, ListChecks, Filter, ShoppingBag, Users, Palette, Store, Wallet, type LucideIcon } from "lucide-react";
import type { TenantOnboarding } from "@/types/dashboard";
import { formatCount } from "@/lib/format";
import { ONBOARDING_STEPS, type OnboardingStepKey } from "@/lib/onboarding-steps";
import { shopInk } from "@/lib/shop-ink";

interface OnboardingTrackerProps {
  tenants: TenantOnboarding[] | undefined;
}

const STEPS = ONBOARDING_STEPS;
const STEP_ICONS: Readonly<Record<OnboardingStepKey, LucideIcon>> = {
  has_orders: ShoppingBag,
  has_team: Users,
  has_branding: Palette,
  has_storefront: Store,
  wallet_funded: Wallet,
};
/** The table is a short list of who to help next; the rest is on Merchants. */
const ROWS = 10;

function Skeleton() {
  return (
    <div className="space-y-2 mt-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-lg bg-gray-200/30 animate-pulse"
        />
      ))}
    </div>
  );
}

export function OnboardingTracker({ tenants }: OnboardingTrackerProps) {
  const [incompleteOnly, setIncompleteOnly] = useState(true);
  const [sortAsc, setSortAsc] = useState(true);

  const filtered = useMemo(() => {
    if (!tenants) return [];
    let list = [...tenants];
    if (incompleteOnly) {
      list = list.filter((t) => t.completionPct < 100);
    }
    list.sort((a, b) =>
      sortAsc
        ? a.completionPct - b.completionPct
        : b.completionPct - a.completionPct,
    );
    return list;
  }, [tenants, incompleteOnly, sortAsc]);

  return (
    <div className="pastel-card p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[var(--pastel-yellow)]/40 flex items-center justify-center">
            <ListChecks className="w-4 h-4 text-[var(--ink-amber)]" />
          </div>
          <h3 className="font-bold text-foreground text-sm">
            Onboarding progress, every shop
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIncompleteOnly(!incompleteOnly)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors border ${
              incompleteOnly
                ? "border-foreground/30 bg-foreground/10 text-foreground"
                : "bg-[var(--background)] border-[var(--card-border)] text-foreground/70 hover:text-foreground"
            }`}
          >
            <Filter className="h-3 w-3" />
            Incomplete
          </button>
          <button
            onClick={() => setSortAsc(!sortAsc)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--background)] border border-[var(--card-border)] text-foreground/70 hover:text-foreground transition-colors"
          >
            {sortAsc ? "Low first" : "High first"}
          </button>
        </div>
      </div>

      {!tenants ? (
        <Skeleton />
      ) : filtered.length === 0 ? (
        <p className="text-sm text-foreground/70 text-center py-8">
          {incompleteOnly
            ? "Every shop finished its first steps."
            : "No shops yet."}
        </p>
      ) : (
        <>
          {/* Table header */}
          <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_auto_72px_44px] gap-2 px-3 mb-2 items-end">
            <span className="text-xs font-semibold text-foreground/70">
              Shop
            </span>
            <div className="flex gap-1">
              {STEPS.map((s) => {
                const Icon = STEP_ICONS[s.key];
                return (
                  <span key={s.key} className="flex w-[4.25rem] flex-col items-center gap-1 text-xs font-semibold text-foreground/70">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {s.label}
                  </span>
                );
              })}
            </div>
            <span className="text-xs font-semibold text-foreground/70 text-right">
              Progress
            </span>
            <span className="text-xs font-semibold text-foreground/70 text-right">
              %
            </span>
          </div>

          {/* Scrollable rows */}
          <div className="space-y-1">
            {filtered.slice(0, ROWS).map((tenant) => (
              <Link
                key={tenant.tenantId}
                href={`/merchants/${tenant.tenantId}`}
                className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_72px_44px] gap-2 items-center px-3 py-1.5 rounded-lg hover:bg-[var(--background)]/80 transition-colors cursor-pointer border border-transparent hover:border-[var(--card-border)]/50"
              >
                {/* Business name */}
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: shopInk(tenant.primaryColor) }}
                  />
                  <span className="text-sm font-medium text-foreground name-dir truncate" title={tenant.businessName}>
                    {tenant.businessName}
                  </span>
                </div>

                {/* Step icons */}
                <div className="flex gap-3 sm:gap-1">
                  {STEPS.map((step) => {
                    const done = tenant.completedSteps.includes(step.key);
                    return (
                      <div key={step.key} className="flex justify-center sm:w-[4.25rem]">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center ${
                          done
                            ? "bg-green-500/15 text-[var(--ink-green)]"
                            : "bg-red-500/5 text-[var(--ink-red)]"
                        }`}
                        title={step.label}
                      >
                        {done ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <X className="h-3.5 w-3.5" />
                        )}
                      </div>
                      </div>
                    );
                  })}
                </div>

                {/* Progress bar */}
                <div className="h-2 rounded-full bg-gray-200/50 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${tenant.completionPct}%`,
                      backgroundColor:
                        tenant.completionPct === 100
                          ? "var(--pastel-green)"
                          : tenant.completionPct >= 60
                            ? "var(--pastel-yellow)"
                            : "var(--pastel-pink)",
                    }}
                  />
                </div>

                {/* Percentage */}
                <span className="text-sm font-bold text-foreground text-right">
                  {tenant.completionPct}%
                </span>
              </Link>
            ))}
          </div>
          {filtered.length > ROWS && (
            <p className="mt-3 px-3 text-xs text-foreground/70">
              {formatCount(ROWS)} of {formatCount(filtered.length)} shops
            </p>
          )}
        </>
      )}
    </div>
  );
}
