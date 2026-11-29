"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, MessageCircle, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useNeedsMoney } from "@/hooks/use-needs-money";
import { useLiveTick } from "@/hooks/use-live-tick";
import { hasPermission } from "@/lib/admin-permissions";
import { formatIQD, formatTime, formatWhen } from "@/lib/format";
import { keptRequestIds } from "@/lib/request-ids";
import { shopActionKey } from "@/lib/shop-actions";
import {
  NEEDS_MONEY_KEY,
  needsMoneyChip,
  stoppedStatusWord,
  type NeedsMoneyReason,
  type NeedsMoneyShop,
} from "@/lib/needs-money";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { NeedsMoneyAddMoney } from "@/components/payments/needs-money-add-money";
import { MoneyReminder } from "@/components/payments/money-reminder";

/** The chip's colour by how urgent its reason is. */
const CHIP_TONE: Record<NeedsMoneyReason, string> = {
  locked: "bg-rose-500/15 text-[var(--ink-red)]",
  debt: "bg-rose-500/15 text-[var(--ink-red)]",
  renewing_short: "bg-amber-500/15 text-[var(--ink-amber)]",
  running_low: "bg-amber-500/15 text-[var(--ink-amber)]",
};

type Open = { tenantId: string; panel: "reminder" | "money" };

/**
 * Needs money (money desk n1, n2, n4): customer shops that are locked, in
 * debt, renewing short or about two days from an empty wallet, most urgent
 * first. A shop on hold, paused or cancelled is listed only while it owes
 * money, tagged with where it stands. From a row, staff send the shop a
 * WhatsApp reminder, and a super admin adds money by hand with the shop
 * page's own Add money form.
 */
export function NeedsMoneyTab() {
  const { role } = useAdminAuth();
  const canRemind = role ? hasPermission(role, "check_payments") : false;
  const canAddMoney = role ? hasPermission(role, "top_up_wallet") : false;
  const queryClient = useQueryClient();
  const now = useLiveTick(60_000);
  const read = useNeedsMoney();
  const { data, error, isLoading, isError, isFetching, refetch } = read;
  const [open, setOpen] = useState<Open | null>(null);
  // Held above the rows, with the shop page's kind: a top-up retried from
  // here or from the shop page after a lost answer is credited once.
  const [topUpIds] = useState(() => keptRequestIds("topup"));
  // While money is being added, its form stays open, so its answer is seen where it was asked.
  const writing = useIsMutating({ mutationKey: shopActionKey(open?.tenantId ?? "") }) > 0;

  if (isError && !data) {
    return <LoadError compact what="the shops that need money" shows="list" onRetry={() => refetch()} retrying={isFetching} error={error} />;
  }

  const toggle = (tenantId: string, panel: Open["panel"]) => {
    if (writing) return;
    setOpen((current) => (current?.tenantId === tenantId && current.panel === panel ? null : { tenantId, panel }));
  };
  const moneyAdded = () => {
    setOpen(null);
    void queryClient.invalidateQueries({ queryKey: NEEDS_MONEY_KEY });
  };

  return (
    <div data-testid="needs-money-tab" className="space-y-3">
      <p className="text-[13px] text-foreground/70 max-w-2xl">
        Shops that are locked, below zero, renewing without enough in the wallet, or about two days from empty. A shop
        that is on hold, paused or cancelled shows only while it owes money. The most urgent come first. Send a reminder
        on WhatsApp from a row; it is noted on the shop&apos;s timeline.
      </p>
      <StaleLine read={read} what="the shops that need money" kept="list" />

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-foreground/70">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : data && data.shops.length > 0 ? (
        <div className="pastel-card overflow-x-auto p-0">
          <table className="w-full text-sm" data-testid="needs-money-list">
            <thead>
              <tr className="text-left text-xs text-foreground/70">
                <th className="px-4 py-2.5 font-medium">Shop</th>
                <th className="px-4 py-2.5 text-right font-medium">Wallet</th>
                <th className="px-4 py-2.5 font-medium">Why</th>
                <th className="px-4 py-2.5 font-medium">Receipt waiting</th>
                <th className="px-4 py-2.5 font-medium">Last top-up</th>
                <th className="px-4 py-2.5 font-medium">Last reminder</th>
                <th className="px-4 py-2.5" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.shops.map((row) => {
                const panel = open?.tenantId === row.tenant_id ? open.panel : null;
                return (
                  <Fragment key={row.tenant_id}>
                    <ShopRow
                      row={row}
                      now={now}
                      panel={panel}
                      canRemind={canRemind}
                      canAddMoney={canAddMoney}
                      onToggle={(which) => toggle(row.tenant_id, which)}
                    />
                    {panel && (
                      <tr className="bg-foreground/[0.02]">
                        <td colSpan={7} className="px-4 pb-4 pt-1">
                          <div className="max-w-xl">
                            {panel === "reminder" ? (
                              <MoneyReminder row={row} />
                            ) : (
                              <NeedsMoneyAddMoney row={row} requestIds={topUpIds} onDone={moneyAdded} />
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="pastel-card flex flex-col items-center gap-2 py-14 text-center" data-testid="needs-money-empty">
          <Check className="w-6 h-6 text-[var(--ink-green)]" />
          <p className="text-sm font-semibold text-foreground">No shop needs money right now.</p>
        </div>
      )}
    </div>
  );
}

interface ShopRowProps {
  row: NeedsMoneyShop;
  now: number;
  panel: Open["panel"] | null;
  canRemind: boolean;
  canAddMoney: boolean;
  onToggle: (panel: Open["panel"]) => void;
}

function ShopRow({ row, now, panel, canRemind, canAddMoney, onToggle }: ShopRowProps) {
  const at = new Date(now);
  const stopped = stoppedStatusWord(row.status);
  return (
    <tr className="border-t border-[var(--card-border)] align-top" data-testid="needs-money-row">
      <td className="px-4 py-3">
        <Link href={`/merchants/${row.tenant_id}`} dir="auto" className="font-semibold text-foreground hover:underline">
          {row.business_name ?? "Shop"}
        </Link>
        {row.display_id !== null && <span className="ml-1.5 text-xs text-foreground/70 tabular-nums">#{row.display_id}</span>}
      </td>
      <td
        className={cn(
          "px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap",
          row.balance_iqd < 0 ? "text-[var(--ink-red)]" : "text-foreground",
        )}
      >
        {formatIQD(row.balance_iqd)}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {stopped && (
            <span
              data-testid="needs-money-stopped"
              className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-semibold text-foreground/80 whitespace-nowrap"
              title="This shop is not running. It is listed because it owes money."
            >
              {stopped}
            </span>
          )}
          {row.reasons.map((reason) => (
            <span key={reason} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", CHIP_TONE[reason])}>
              {needsMoneyChip(row, reason)}
            </span>
          ))}
          {row.renewal_off && (
            <span
              className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-semibold text-foreground/80 whitespace-nowrap"
              title="Money alone does not open the shop: it presses Pay on its lock screen, or staff turn renewal on."
            >
              Renewal off
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
        {row.pending_receipt_iqd ? (
          <>
            <span className="font-semibold text-foreground">{formatIQD(row.pending_receipt_iqd)}</span>
            <span className="block text-xs text-foreground/70">On Receipts</span>
          </>
        ) : (
          <span className="text-foreground/50">None</span>
        )}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-foreground/80">
        {row.last_topup ? (
          <>
            <span className="tabular-nums">{formatIQD(row.last_topup.amount_iqd)}</span>
            <span className="block text-xs text-foreground/70">{formatWhen(row.last_topup.at, at)}</span>
          </>
        ) : (
          <span className="text-foreground/50">Never</span>
        )}
      </td>
      <td className="px-4 py-3 text-foreground/80" data-testid="needs-money-last-reminder">
        {row.last_reminder ? (
          <>
            Sent {formatTime(row.last_reminder.at)} by {row.last_reminder.by}
            <span className="block text-xs text-foreground/70">{formatWhen(row.last_reminder.at, at)}</span>
          </>
        ) : (
          <span className="text-foreground/50">None yet</span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-1.5">
          {canRemind && (
            <button
              type="button"
              aria-expanded={panel === "reminder"}
              onClick={() => onToggle("reminder")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                panel === "reminder"
                  ? "border-foreground bg-foreground text-background"
                  : "border-[var(--card-border)] text-foreground hover:bg-foreground/5",
              )}
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden />
              Reminder
            </button>
          )}
          {canAddMoney && (
            <button
              type="button"
              aria-expanded={panel === "money"}
              onClick={() => onToggle("money")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                panel === "money" ? "bg-emerald-900 text-white" : "bg-emerald-700 text-white hover:bg-emerald-800",
              )}
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden />
              Add money
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
