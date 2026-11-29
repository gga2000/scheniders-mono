"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { PAYMENTS_DESK_TABS, deskTabFrom, type PaymentsDeskTab } from "@/lib/payments-desk-tabs";
import { SupportAlertsToggle } from "@/components/support/support-alerts-toggle";
import { ReceiptsTab } from "@/components/payments/receipts-tab";
import { NeedsMoneyTab } from "@/components/payments/needs-money-tab";
import { GiveTab } from "@/components/payments/give-tab";
import { TodayTab } from "@/components/payments/today-tab";
import { useNeedsMoney } from "@/hooks/use-needs-money";

/**
 * The money desk (Ali's yes 29 Nov): the Payments page grows four tabs,
 * Receipts first. The tab is kept in the address, so a link or a reload opens
 * the same one. Staff who handle support turn phone alerts on here too: one
 * device gets new receipts and new support chats.
 */
export function PaymentsDesk() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<PaymentsDeskTab>(() => deskTabFrom(searchParams.get("tab")));
  const { role } = useAdminAuth();
  const canHaveAlerts = role ? hasPermission(role, "handle_support") : false;
  // The tab says how many shops need money, from the same read as the tab itself.
  const needingMoney = useNeedsMoney().data?.shops.length ?? 0;

  // Keep the address in step with the tab, so deep links and reloads open it again.
  useEffect(() => {
    const current = searchParams.get("tab");
    if (activeTab === "receipts" && current === null) return;
    if (current === activeTab) return;
    const params = new URLSearchParams(Array.from(searchParams.entries()));
    if (activeTab === "receipts") params.delete("tab");
    else params.set("tab", activeTab);
    const qs = params.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  }, [activeTab, searchParams, router]);

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground">Payments</h1>
          <p className="text-[13px] text-foreground/70 max-w-2xl">
            Receipts to check, shops that need money, free days and today&apos;s money.
          </p>
        </div>
        {canHaveAlerts && (
          <div className="flex flex-col items-end gap-1" data-testid="payments-alerts">
            <SupportAlertsToggle />
            <p className="text-xs text-foreground/70">Phone alerts for new receipts and support chats</p>
          </div>
        )}
      </div>

      <div className="flex gap-1 border-b border-[var(--card-border)]">
        {PAYMENTS_DESK_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "px-4 py-2.5 text-sm font-semibold transition-colors",
              activeTab === tab.id ? "text-foreground border-b-2 border-foreground" : "text-foreground/70 hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.id === "needs-money" && needingMoney > 0 && (
              <>
                {" "}
                <span className="ml-1 rounded-full bg-rose-500/15 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--ink-red)]">
                  {needingMoney}
                </span>
              </>
            )}
          </button>
        ))}
      </div>

      {activeTab === "receipts" && <ReceiptsTab />}
      {activeTab === "needs-money" && <NeedsMoneyTab />}
      {activeTab === "give" && <GiveTab />}
      {activeTab === "today" && <TodayTab />}
    </div>
  );
}
