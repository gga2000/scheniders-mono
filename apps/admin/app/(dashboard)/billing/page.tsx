"use client";

import { useState } from "react";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CreditCard,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
} from "lucide-react";
import { ExportButton } from "@/components/shared/export-button";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { EmptyState, PageHead, SkeletonRows, TABLE_HEAD } from "@/components/shared/kit";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { keptRequestIds, requestKey, shopKey } from "@/lib/request-ids";
import { STAFF_REASON_MAX } from "@/lib/billing-lock-tools";
import { STAFF_TOPUP_MIN_IQD } from "@/lib/topup-queue";
import { cn } from "@/lib/utils";
import { quickTopUpPlan } from "@/lib/quick-top-up";
import { formatCount, formatIQD, formatWhen } from "@/lib/format";
import { useAdminAuth, useCan } from "@/hooks/use-admin-auth";
import { adminFetch } from "@/lib/admin-fetch";
import { postJson } from "@/lib/send-json";
import { planLabel } from "@/types/admin";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The top-up route's answer: a repeat of a done request moved no money. */
const topupAnswerSchema = z
  .object({ newBalance: z.number(), walletNow: z.number().optional(), duplicate: z.boolean().default(false) })
  // An answer from before walletNow says only the credit's own balance.
  .transform((answer) => ({ ...answer, walletNow: answer.walletNow ?? answer.newBalance }));

interface WalletRow {
  tenant_id: string;
  business_name: string;
  plan: string;
  status: string;
  balance_iqd: number;
  threshold_iqd: number;
  total_charged_iqd: number;
  total_topped_up_iqd: number;
}

interface Transaction {
  id: string;
  tenant_id: string;
  type: string;
  amount_iqd: number;
  balance_after_iqd: number;
  description: string | null;
  created_at: string;
  tenants: { business_name: string } | null;
}

interface BillingData {
  wallets: WalletRow[];
  recentTransactions: Transaction[];
  summary: {
    totalBalance: number;
    totalCharged: number;
    totalToppedUp: number;
    lowBalanceCount: number;
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TYPE_STYLES: Record<string, string> = {
  topup: "bg-green-500/15 text-[var(--ink-green)]",
  charge: "bg-foreground/[0.06] text-foreground/80",
  refund: "bg-blue-500/15 text-[var(--ink-blue)]",
  adjustment: "bg-purple-500/15 text-[var(--ink-violet)]",
};

/** The wallet's line kinds, as staff say them; the database writes "topup". */
const TYPE_LABELS: Record<string, string> = {
  topup: "Top-up",
  charge: "Charge",
  refund: "Refund",
  adjustment: "Correction",
};

const PRESET_AMOUNTS = [25_000, 50_000, 100_000, 250_000, 500_000];

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

async function fetchBilling(): Promise<BillingData> {
  const res = okOrLoadFailure(await adminFetch("/api/billing"), "the wallets");
  return res.json();
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function BillingPage() {
  const queryClient = useQueryClient();
  const can = useCan();
  const { isLoading: roleLoading } = useAdminAuth();
  // Adding money needs top_up_wallet. The form is drawn while the role loads,
  // so the tables below hold still for the super admins who use it; support
  // staff, who would only get a refusal, see it leave.
  const showTopUp = roleLoading || can("top_up_wallet");
  const pageRead = useQuery<BillingData>({
    queryKey: ["admin", "billing"],
    queryFn: fetchBilling,
    staleTime: 30_000,
    refetchInterval: pollEvery(60_000),
  });
  const { data, isLoading, isError, error, refetch, isFetching } = pageRead;

  // Top-up form state
  const [topupTenantId, setTopupTenantId] = useState("");
  const [topupAmount, setTopupAmount] = useState<number | "">("");
  const [topupDescription, setTopupDescription] = useState("");
  // Shared with the shop page's Add money: one id for one shop and amount.
  const [requestIds] = useState(() => keptRequestIds("topup"));

  const topupMutation = useMutation({
    mutationFn: async (payload: {
      tenant_id: string;
      amount: number;
      description: string;
      request_id: string;
    }) =>
      // A lost answer says so and never shows a parser's words; a top-up the
      // server had done already comes back as a repeat (round 21).
      topupAnswerSchema.parse(await postJson("/api/billing/topup", payload)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "billing"] });
      requestIds.done();
      setTopupTenantId("");
      setTopupAmount("");
      setTopupDescription("");
    },
  });

  // The lines under the form answer the last press. A change to the form
  // clears them, so a refusal or a success is never read as being about the
  // next shop; the form is held while a top-up runs (round 17).
  function changeTopup(apply: () => void) {
    topupMutation.reset();
    apply();
  }

  function handleTopup(e: React.FormEvent) {
    e.preventDefault();
    const description = topupDescription.trim();
    if (topupPlan.kind !== "ready") return;
    topupMutation.mutate({
      tenant_id: topupTenantId,
      amount: topupPlan.amount,
      description,
      // Same shop and amount asked again (a retry, the reason reworded) reuses the id.
      request_id: requestIds.idFor(requestKey(shopKey(topupTenantId), topupPlan.amount)),
    });
  }

  const wallets = data?.wallets ?? [];
  const transactions = data?.recentTransactions ?? [];
  const summary = data?.summary;

  // Sort wallets by balance descending
  const sortedWallets = [...wallets].sort(
    (a, b) => b.balance_iqd - a.balance_iqd
  );
  // Named before the press: which shop, how much, its wallet now (audit W-03).
  const topupShop = wallets.find((w) => w.tenant_id === topupTenantId);
  const topupPlan = quickTopUpPlan(topupShop, topupAmount, topupDescription);
  const toppedUpShop = wallets.find((w) => w.tenant_id === topupMutation.variables?.tenant_id);

  const header = (
    <>
      <PageHead title="Wallets" note="Every shop's wallet, its top-ups and its charges.">
        {/* The transactions file needs adjust_balance (api/export). */}
        {can("adjust_balance") && <ExportButton type="transactions" label="Export transactions" />}
      </PageHead>
      <StaleLine read={pageRead} what="the wallets" />
    </>
  );

  if (isError && !data) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        {header}
        <LoadError what="the wallets" error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {header}

      {/* Headline numbers, each naming its window (board v6: one surface). */}
      <NumberStrip columns={4} label="Wallet numbers">
        <NumberCell label="In wallets, now" value={summary ? formatIQD(summary.totalBalance) : "..."} />
        <NumberCell label="Charged, all time" value={summary ? formatIQD(summary.totalCharged) : "..."} />
        <NumberCell label="Added, all time" value={summary ? formatIQD(summary.totalToppedUp) : "..."} />
        <NumberCell
          label="Wallets under their alert amount, now"
          value={summary ? formatCount(summary.lowBalanceCount) : "..."}
          alert={(summary?.lowBalanceCount ?? 0) > 0}
        />
      </NumberStrip>

      {/* Top-up Form */}
      {showTopUp && (
        <div className="pastel-card p-4 md:p-5">
          <h2 className="text-sm font-semibold text-foreground mb-3">
            Quick top-up
          </h2>
          <form
            onSubmit={handleTopup}
            className="grid gap-x-3 gap-y-1.5 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
          >
            <div className="min-w-0">
              <label htmlFor="topup-shop" className="block text-xs font-medium text-foreground/70 mb-1">
                Shop
              </label>
              <select
                id="topup-shop"
                value={topupTenantId}
                onChange={(e) => changeTopup(() => setTopupTenantId(e.target.value))}
                disabled={topupMutation.isPending}
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 disabled:opacity-60"
              >
                <option value="">Pick a shop</option>
                {sortedWallets.map((w) => (
                  <option key={w.tenant_id} value={w.tenant_id}>
                    {w.business_name} ({formatIQD(w.balance_iqd)})
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="topup-amount" className="block text-xs font-medium text-foreground/70 mb-1">
                Amount (IQD)
              </label>
              <input
                id="topup-amount"
                type="number"
                value={topupAmount}
                onChange={(e) =>
                  changeTopup(() => setTopupAmount(e.target.value ? Number(e.target.value) : ""))
                }
                disabled={topupMutation.isPending}
                placeholder="Another amount"
                min={STAFF_TOPUP_MIN_IQD}
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 disabled:opacity-60"
              />
            </div>

            {/* Reason: on the wallet line and in the staff log */}
            <div className="min-w-0">
              <label htmlFor="topup-reason" className="block text-xs font-medium text-foreground/70 mb-1">
                Reason (saved in the log)
              </label>
              <input
                id="topup-reason"
                type="text"
                value={topupDescription}
                onChange={(e) => changeTopup(() => setTopupDescription(e.target.value))}
                disabled={topupMutation.isPending}
                placeholder="e.g. Qi transfer, receipt 12"
                maxLength={STAFF_REASON_MAX}
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 disabled:opacity-60"
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={topupPlan.kind !== "ready" || topupMutation.isPending}
              className="px-5 py-2 rounded-xl bg-foreground text-background text-sm font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap flex items-center gap-2"
            >
              {topupMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowUpRight className="w-4 h-4" />
              )}
              {topupPlan.kind === "ready" ? topupPlan.button : "Top up"}
            </button>

            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-4 sm:mt-1">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={topupAmount === preset}
                  onClick={() => changeTopup(() => setTopupAmount(preset))}
                  disabled={topupMutation.isPending}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums border transition-all disabled:opacity-60 ${
                    topupAmount === preset
                      ? "bg-foreground text-background border-foreground"
                      : "bg-[var(--card-bg)] text-foreground/70 border-[var(--card-border)] hover:border-foreground/30"
                  }`}
                >
                  {formatCount(preset)}
                </button>
              ))}
              <span className="ml-1 text-xs text-foreground/70">At least {formatIQD(STAFF_TOPUP_MIN_IQD)} at once</span>
            </div>
          </form>

          {topupPlan.kind === "ready" && (
            <p className="text-xs text-foreground/75 mt-3">{topupPlan.sentence}</p>
          )}
          {topupPlan.kind === "blocked" && (
            <p className="text-xs text-[var(--ink-red)] mt-3">{topupPlan.words}</p>
          )}

          {topupMutation.isError && (
            <p className="text-xs text-[var(--ink-red)] mt-2">
              {(topupMutation.error as Error).message}
            </p>
          )}
          {topupMutation.isSuccess && (
            <p className="text-xs text-[var(--ink-green)] mt-2">
              {/* A repeat's balance is the one right after the first credit, not
                  today's: the wallet list below, read again, shows today's. */}
              {topupMutation.data.duplicate
                ? `${formatIQD(topupMutation.variables.amount)} was already added${toppedUpShop ? ` to ${toppedUpShop.business_name}` : ""}, so it was not added again.`
                : `Added ${formatIQD(topupMutation.variables.amount)}${toppedUpShop ? ` to ${toppedUpShop.business_name}` : ""}. Wallet now ${formatIQD(topupMutation.data.walletNow)}.`}
            </p>
          )}
        </div>
      )}

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 items-start lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4">
        {/* Left: Wallet Balances Table */}
        <div className="pastel-card overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--card-border)]">
            <h2 className="text-sm font-semibold text-foreground">
              Wallet balances
            </h2>
          </div>

          {isLoading ? (
            <SkeletonRows count={10} row="h-9" className="p-4" />
          ) : sortedWallets.length === 0 ? (
            <EmptyState icon={Wallet} title="No wallets yet">
              Every shop gets a wallet when it opens. It shows here at once.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--card-border)]">
                    <th className={cn(TABLE_HEAD, "px-3")}>Shop</th>
                    <th className={cn(TABLE_HEAD, "px-3")}>Plan</th>
                    <th className={cn(TABLE_HEAD, "px-3 text-right")}>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedWallets.map((w) => {
                    const isLow = w.balance_iqd < w.threshold_iqd;
                    return (
                      <tr
                        key={w.tenant_id}
                        className={`border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors ${
                          isLow ? "bg-rose-500/5" : ""
                        }`}
                      >
                        <td className="max-w-56 max-[1360px]:max-w-44 px-3 py-2.5">
                          <ShopNameLink id={w.tenant_id} name={w.business_name} displayId={null} />
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="whitespace-nowrap text-xs font-semibold">
                            {planLabel(w.plan)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">
                          {/* Colour only where a shop needs a call: a wallet that is fine says nothing. */}
                          {isLow && (
                            <span
                              className="mr-2 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-[var(--ink-red)]"
                              title={`Under its alert amount, ${formatIQD(w.threshold_iqd)}`}
                            >
                              Low
                            </span>
                          )}
                          {formatIQD(w.balance_iqd)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Recent Transactions */}
        <div className="pastel-card overflow-hidden lg:sticky lg:top-4">
          <div className="border-b border-[var(--card-border)] px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              Recent wallet lines
            </h2>
          </div>

          {isLoading ? (
            <SkeletonRows count={10} row="h-9" className="p-4" />
          ) : transactions.length === 0 ? (
            <EmptyState icon={CreditCard} title="Nothing moved yet">
              Top-ups, charges, refunds and corrections show here, newest first.
            </EmptyState>
          ) : (
            <div className="max-h-[calc(100vh-9rem)] overflow-y-auto px-4 py-1.5">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center gap-3 py-2 border-b border-[var(--card-border)] last:border-0"
                >
                  {/* Type badge */}
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                      TYPE_STYLES[tx.type] ?? "bg-foreground/[0.06] text-foreground"
                    }`}
                  >
                    {TYPE_LABELS[tx.type] ?? tx.type}
                  </span>

                  {/* Amount + direction icon */}
                  <div className="flex shrink-0 items-center gap-1">
                    {tx.type === "topup" || tx.type === "refund" ? (
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--ink-green)] shrink-0" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5 text-foreground/70 shrink-0" />
                    )}
                    <span className="whitespace-nowrap text-sm font-semibold text-foreground tabular-nums">
                      {formatIQD(Number(tx.amount_iqd) || 0)}
                    </span>
                  </div>

                  {/* Business name */}
                  <span className="text-xs text-foreground/70 truncate name-dir flex-1 min-w-0" title={tx.tenants?.business_name ?? "Shop removed"}>
                    {tx.tenants?.business_name ?? "Shop removed"}
                  </span>

                  {/* Time ago */}
                  <span className="text-xs text-foreground/70 shrink-0">
                    {formatWhen(tx.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
