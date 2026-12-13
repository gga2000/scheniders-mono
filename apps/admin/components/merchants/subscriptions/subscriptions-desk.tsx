"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, LayoutGrid, Rows3, Search, X } from "lucide-react";
import { BulkActionDialog } from "@/components/merchants/bulk-action-dialog";
import { MerchantBulkBar } from "@/components/merchants/merchant-bulk-bar";
import { MerchantsViewSwitch } from "@/components/merchants/merchants-view-switch";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useSubscriptionDesk } from "@/hooks/use-subscription-desk";
import { downloadSelectedShops } from "@/lib/download-export";
import { formatCount } from "@/lib/format";
import {
  DESK_PAGE_SIZE,
  MAIN_STATES,
  STATE_FACTS,
  SUBSCRIPTION_STATES,
  type DeskAnswer,
  type SubscriptionState,
} from "@/lib/subscription-desk";
import { useAdminStore } from "@/store/use-admin-store";
import { PLAN_FILTER_OPTIONS } from "@/types/admin";
import { cn } from "@/lib/utils";
import { TONE } from "./state-pill";
import { SubscriptionCard } from "./subscription-card";
import { SubscriptionSheet } from "./subscription-sheet";

/** The search box waits this long after the last key before it asks the server. */
const SEARCH_WAIT_MS = 300;

function NumbersBar({ bar }: { bar: DeskAnswer["bar"] | undefined }) {
  // No numbers until they are read: a zero here would pass for a real total.
  const n = (value: number | undefined) => (value === undefined ? "—" : formatCount(value));
  const tiles: Array<{ label: string; value: string; note?: string; alert?: boolean }> = [
    { label: "Paying shops", value: n(bar?.paying), note: bar ? `${formatCount(bar.new_paying_30d)} first paid in 30 days` : undefined },
    { label: "Plan prices a month", value: n(bar?.plan_prices_iqd), note: "IQD, paying shops, list price" },
    { label: "Our fees, 30 days", value: n(bar?.fees_30d_iqd), note: "IQD" },
    {
      label: "Renew in 7 days",
      value: n(bar?.renews_7d),
      note: bar ? `${formatCount(bar.renews_7d_short)} cannot cover it` : undefined,
      alert: (bar?.renews_7d_short ?? 0) > 0,
    },
    { label: "Locked, not paid", value: n(bar?.locked), note: "shops", alert: (bar?.locked ?? 0) > 0 },
    {
      label: "On trial",
      value: n(bar?.trials),
      note: bar ? `${formatCount(bar.trials_ending)} end within 3 days` : undefined,
    },
  ];
  return (
    <div className="grid grid-cols-6 rounded-2xl bg-[#1c1b19] text-white py-4 dark:ring-1 dark:ring-white/10">
      {tiles.map((tile) => (
        <div key={tile.label} className="px-5 border-r border-white/10 last:border-r-0">
          <p className="text-xs text-white/60">{tile.label}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{tile.value}</p>
          {tile.note && <p className={cn("mt-0.5 text-xs", tile.alert ? "text-red-300 font-semibold" : "text-white/60")}>{tile.note}</p>}
        </div>
      ))}
    </div>
  );
}

function StateChip({
  label,
  count,
  tone,
  picked,
  onPick,
  hint,
}: {
  label: string;
  count: number | undefined;
  tone: keyof typeof TONE;
  picked: boolean;
  onPick: () => void;
  hint?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      title={hint}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-shadow",
        TONE[tone].soft,
        picked && cn("ring-2", TONE[tone].ring),
      )}
    >
      {label}
      <span className="rounded-full bg-white/70 dark:bg-black/30 px-2 text-xs tabular-nums">{count === undefined ? "—" : formatCount(count)}</span>
    </button>
  );
}

/**
 * Merchants > Subscriptions. Every customer shop sits in exactly one money
 * state, the chips count them and add up to All, and the list comes most
 * urgent first, so its top is the day's call list. Cards or one line a shop.
 */
export function SubscriptionsDesk() {
  const [state, setState] = useState<SubscriptionState | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showMore, setShowMore] = useState(false);
  const [bulkAction, setBulkAction] = useState<string | null>(null);

  const look = useAdminStore((s) => s.subscriptionsLook);
  const setLook = useAdminStore((s) => s.setSubscriptionsLook);
  const selected = useAdminStore((s) => s.selectedMerchants);
  const toggle = useAdminStore((s) => s.toggleMerchantSelection);
  const clearSelection = useAdminStore((s) => s.clearSelection);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed);
      setPage(1);
    }, SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // Ticks made in another view belong to its list: this view starts with none, and leaves none behind.
  useEffect(() => {
    clearSelection();
    return () => clearSelection();
  }, [clearSelection]);

  // A tick stays with the page it was made on: the bulk window names plans from the shops on screen.
  useEffect(() => {
    clearSelection();
  }, [state, plan, search, page, clearSelection]);

  const read = useSubscriptionDesk({ state, plan, search, page });
  const { data, isLoading, isError, error, isFetching, refetch } = read;

  function pick(next: SubscriptionState | null) {
    setState(next);
    setPage(1);
  }

  function handleBulkAction(action: string) {
    if (action === "export") {
      downloadSelectedShops([...selected]).catch(() => toast.error("The export failed. Try again."));
      return;
    }
    setBulkAction(action);
  }

  const counts = data?.counts;
  // A state under "More" comes out on its own once it is picked or has shops in it.
  const moreStates = SUBSCRIPTION_STATES.filter((s) => !MAIN_STATES.includes(s));
  const moreCount = counts ? moreStates.reduce((sum, s) => sum + (counts[s] ?? 0), 0) : undefined;
  const pages = data ? Math.max(1, Math.ceil(data.total / DESK_PAGE_SIZE)) : 1;
  const shops = data?.shops ?? [];

  return (
    <div className="p-4 md:p-6 space-y-4 merchants-page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground">Subscriptions</h1>
          <p className="text-sm text-foreground/60">Every shop in one money state, most urgent first. The demo store and prospect stores are not counted.</p>
        </div>
        <MerchantsViewSwitch />
      </div>

      <NumbersBar bar={data?.bar} />

      <div className="rounded-3xl bg-[var(--card-bg)] border border-[var(--card-border)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Search by name, shop number, phone or email..."
              aria-label="Search shops"
              className="w-full pl-11 pr-10 py-3 text-sm rounded-2xl bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30 focus:ring-2 focus:ring-foreground/5 placeholder:text-foreground/40"
            />
            {typed && (
              <button
                type="button"
                onClick={() => setTyped("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-foreground/50 hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select
            value={plan ?? ""}
            onChange={(e) => {
              setPlan(e.target.value || null);
              setPage(1);
            }}
            aria-label="Plan"
            className="py-3 px-3 text-sm rounded-2xl bg-[var(--background)] border border-[var(--card-border)] text-foreground"
          >
            <option value="">All plans</option>
            {PLAN_FILTER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <div className="flex items-center gap-0.5 bg-[var(--background)] rounded-xl p-1 border border-[var(--card-border)]">
            {([
              ["cards", LayoutGrid, "Cards"],
              ["sheet", Rows3, "Sheet"],
            ] as const).map(([value, Icon, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={look === value}
                onClick={() => setLook(value)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all",
                  look === value ? "bg-[var(--card-bg)] text-foreground shadow-sm dark:bg-primary dark:text-black" : "text-foreground/70 hover:text-foreground",
                )}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StateChip label="All" count={data?.all} tone="grey" picked={state === null} onPick={() => pick(null)} />
          {SUBSCRIPTION_STATES.filter((s) => MAIN_STATES.includes(s) || showMore || state === s)
            .sort((a, b) => Number(MAIN_STATES.includes(b)) - Number(MAIN_STATES.includes(a)))
            .map((s) => (
              <StateChip
                key={s}
                label={STATE_FACTS[s].label}
                hint={STATE_FACTS[s].hint}
                count={counts ? (counts[s] ?? 0) : undefined}
                tone={STATE_FACTS[s].tone}
                picked={state === s}
                onPick={() => pick(s)}
              />
            ))}
          <button
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-foreground/70 hover:text-foreground border border-[var(--card-border)]"
          >
            {showMore ? "Less" : "More"}
            {!showMore && moreCount !== undefined && (
              <span className="rounded-full bg-foreground/5 px-2 text-xs tabular-nums">{formatCount(moreCount)}</span>
            )}
          </button>
        </div>
      </div>

      <StaleLine read={read} what="the subscriptions" kept="list" />

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading the subscriptions">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-foreground/5 animate-pulse" />
          ))}
        </div>
      ) : isError && !data ? (
        <LoadError what="the subscriptions" shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : shops.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center">
          <p className="text-sm font-semibold text-foreground">
            {search.trim() ? `No shop matches "${search.trim()}"${state ? " in this state" : ""}.` : state ? `No shop is "${STATE_FACTS[state].label}" right now.` : "No shops yet."}
          </p>
          {(state || search.trim() || plan) && (
            <button
              type="button"
              onClick={() => {
                pick(null);
                setPlan(null);
                setTyped("");
              }}
              className="mt-3 text-sm font-semibold underline text-foreground/80 hover:text-foreground"
            >
              Show every shop
            </button>
          )}
        </div>
      ) : look === "cards" ? (
        <div className="space-y-3">
          {shops.map((shop) => (
            <SubscriptionCard key={shop.id} shop={shop} selected={selected.has(shop.id)} onToggle={toggle} />
          ))}
        </div>
      ) : (
        <SubscriptionSheet shops={shops} selected={selected} onToggle={toggle} />
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-3 py-1.5 font-semibold disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            Previous
          </button>
          <span className="text-foreground/70 tabular-nums">
            Page {page} of {pages} · {formatCount(data.total)} shops
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-3 py-1.5 font-semibold disabled:opacity-40"
          >
            Next
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <MerchantBulkBar selectedCount={selected.size} onClearSelection={clearSelection} onBulkAction={handleBulkAction} compare={false} />
      <BulkActionDialog
        action={bulkAction}
        selectedCount={selected.size}
        selectedIds={[...selected]}
        planOf={bulkAction === "change-plan" ? new Map(shops.map((s) => [s.id, s.plan])) : undefined}
        onClose={() => setBulkAction(null)}
        onSuccess={() => {
          clearSelection();
          refetch();
        }}
      />
    </div>
  );
}
