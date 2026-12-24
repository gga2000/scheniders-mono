"use client";

import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { PAYMENTS_DESK_TABS, deskTabFrom, type PaymentsDeskTab } from "@/lib/payments-desk-tabs";
import { PageHead } from "@/components/shared/kit";
import { SupportAlertsToggle } from "@/components/support/support-alerts-toggle";
import { ReceiptsTab } from "@/components/payments/receipts-tab";
import { NeedsMoneyTab } from "@/components/payments/needs-money-tab";
import { GiveTab } from "@/components/payments/give-tab";
import { TodayTab } from "@/components/payments/today-tab";
import { useNeedsMoney } from "@/hooks/use-needs-money";
import { useReceiptReads } from "@/hooks/use-receipt-reads";
import { useReceiptsQueue } from "@/hooks/use-receipts-queue";
import { ConsoleLangProvider, useMerchantsLang, useT } from "@/lib/console-lang";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";

/**
 * The money desk (Ali's yes 29 Nov): the Payments page grows four tabs,
 * Receipts first. The tab is kept in the address, so a link or a reload opens
 * the same one. Staff who handle support turn phone alerts on here too: one
 * device gets new receipts and new support chats.
 */
export function PaymentsDesk() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <PaymentsDeskPage langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
      </div>
    </ConsoleLangProvider>
  );
}

function PaymentsDeskPage({ langSwitch }: { langSwitch: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  // The address decides the tab: a bell row or the menu's "Payments to check"
  // links to plain /payments and must open Receipts, whichever tab is open.
  const addressTab = deskTabFrom(searchParams.get("tab"));
  // A press shows its tab at once, before the address catches up; any later
  // move of the address wins over it.
  const [shown, setShown] = useState<{ tab: PaymentsDeskTab; address: PaymentsDeskTab }>({ tab: addressTab, address: addressTab });
  let activeTab = shown.tab;
  if (shown.address !== addressTab) {
    activeTab = addressTab;
    setShown({ tab: addressTab, address: addressTab });
  }
  const { role } = useAdminAuth();
  const canHaveAlerts = role ? hasPermission(role, "handle_support") : false;
  const selfAdded = useReceiptReads(role ? hasPermission(role, "check_payments") : false).data?.reads.filter((read) => read.credited_at !== null).length ?? 0;
  // Receipts and Needs money say how many wait, from the same reads as the tabs themselves.
  const counts: Partial<Record<PaymentsDeskTab, number>> = {
    receipts: (useReceiptsQueue().data?.length ?? 0) + selfAdded,
    "needs-money": useNeedsMoney().data?.shops.length ?? 0,
  };

  /** Opens a tab and puts it in the address, so deep links and reloads open it again. */
  const openTab = (tab: PaymentsDeskTab) => {
    setShown({ tab, address: addressTab });
    if (tab === addressTab) return;
    const params = new URLSearchParams(Array.from(searchParams.entries()));
    if (tab === "receipts") params.delete("tab");
    else params.set("tab", tab);
    const qs = params.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  };

  return (
    <div className="p-4 md:p-6 space-y-5">
      <PageHead
        title={t("Payments", "الدفعات")}
        note={t(
          "Receipts to check, shops that need money, free days and today's money.",
          "وصولات لازم تنشاف، متاجر تحتاج فلوس، أيام مجانية وفلوس اليوم.",
        )}
      >
        {canHaveAlerts && (
          <div className="flex flex-col items-end gap-1" data-testid="payments-alerts">
            <SupportAlertsToggle />
            <p className="text-xs text-foreground/70">
              {t("Phone alerts for new receipts and support chats", "تنبيهات بالموبايل للوصولات الجديدة ومحادثات الدعم")}
            </p>
          </div>
        )}
        {langSwitch}
      </PageHead>

      <div className="flex gap-1 border-b border-[var(--card-border)]">
        {PAYMENTS_DESK_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => openTab(tab.id)}
            className={cn(
              "inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors",
              activeTab === tab.id ? "text-foreground border-b-2 border-foreground" : "text-foreground/70 hover:text-foreground",
            )}
          >
            {t(tab.label, tab.labelAr)}
            {(counts[tab.id] ?? 0) > 0 && (
              <>
                {" "}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                    tab.id === "needs-money" ? "bg-rose-500/15 text-[var(--ink-red)]" : "bg-amber-500/15 text-[var(--ink-amber)]",
                  )}
                >
                  {counts[tab.id]}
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
