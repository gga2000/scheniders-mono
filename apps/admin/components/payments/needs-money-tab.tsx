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
import { useConsoleLang, useT } from "@/lib/console-lang";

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
  const t = useT();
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
    return <LoadError compact what={t("the shops that need money", "المتاجر اللي تحتاج فلوس")} shows="list" onRetry={() => refetch()} retrying={isFetching} error={error} />;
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
        {t(
          "Shops that are locked, below zero, renewing without enough in the wallet, or about two days from empty. A shop that is on hold, paused or cancelled shows only while it owes money. The most urgent come first. Send a reminder on WhatsApp from a row; it is noted on the shop's timeline.",
          "متاجر مقفولة، أو بالسالب، أو تتجدد والمحفظة ما تكفي، أو باقي يومين تقريباً وتخلص. المتجر الموقوف أو المتوقف مؤقتاً أو الملغي يطلع بس إذا عليه فلوس. الأهم يطلع أول. دز تذكير بالواتساب من السطر؛ ينكتب بسجل المتجر.",
        )}
      </p>
      <StaleLine read={read} what={t("the shops that need money", "المتاجر اللي تحتاج فلوس")} kept="list" />

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-foreground/70">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : data && data.shops.length > 0 ? (
        <div className="pastel-card overflow-x-auto p-0">
          <table className="w-full text-sm" data-testid="needs-money-list">
            <thead>
              <tr className="text-left text-xs text-foreground/70">
                <th className="px-4 py-2.5 font-medium">{t("Shop", "المتجر")}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t("Wallet", "المحفظة")}</th>
                <th className="px-4 py-2.5 font-medium">{t("Why", "ليش")}</th>
                <th className="px-4 py-2.5 font-medium">{t("Receipt waiting", "وصل ينتظر")}</th>
                <th className="px-4 py-2.5 font-medium">{t("Last top-up", "آخر شحن")}</th>
                <th className="px-4 py-2.5 font-medium">{t("Last reminder", "آخر تذكير")}</th>
                <th className="px-4 py-2.5" aria-label={t("Actions", "الإجراءات")} />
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
          <p className="text-sm font-semibold text-foreground">{t("No shop needs money right now.", "ماكو متجر يحتاج فلوس هسه.")}</p>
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
  const t = useT();
  const lang = useConsoleLang();
  const at = new Date(now);
  const stopped = stoppedStatusWord(row.status, lang);
  return (
    <tr className="border-t border-[var(--card-border)] align-top" data-testid="needs-money-row">
      <td className="px-4 py-3">
        <Link href={`/merchants/${row.tenant_id}`} dir="auto" className="font-semibold text-foreground hover:underline">
          {row.business_name ?? t("Shop", "متجر")}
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
              title={t("This shop is not running. It is listed because it owes money.", "هذا المتجر ما يشتغل. طالع بالقائمة لأن عليه فلوس.")}
            >
              {stopped}
            </span>
          )}
          {row.reasons.map((reason) => (
            <span key={reason} className={cn("rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", CHIP_TONE[reason])}>
              {needsMoneyChip(row, reason, lang)}
            </span>
          ))}
          {row.renewal_off && (
            <span
              className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-semibold text-foreground/80 whitespace-nowrap"
              title={t(
                "Money alone does not open the shop: it presses Pay on its lock screen, or staff turn renewal on.",
                "الفلوس وحدها ما تفتح المتجر: لازم يدوس ادفع بشاشة القفل، أو الموظفين يشغّلون التجديد.",
              )}
            >
              {t("Renewal off", "التجديد مطفي")}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
        {row.pending_receipt_iqd ? (
          <>
            <span className="font-semibold text-foreground">{formatIQD(row.pending_receipt_iqd)}</span>
            <span className="block text-xs text-foreground/70">{t("On Receipts", "بالوصولات")}</span>
          </>
        ) : (
          <span className="text-foreground/50">{t("None", "ماكو")}</span>
        )}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-foreground/80">
        {row.last_topup ? (
          <>
            <span className="tabular-nums">{formatIQD(row.last_topup.amount_iqd)}</span>
            <span className="block text-xs text-foreground/70">{formatWhen(row.last_topup.at, at, lang)}</span>
          </>
        ) : (
          <span className="text-foreground/50">{t("Never", "أبد")}</span>
        )}
      </td>
      <td className="px-4 py-3 text-foreground/80" data-testid="needs-money-last-reminder">
        {row.last_reminder ? (
          <>
            {t("Sent", "انرسل")} {formatTime(row.last_reminder.at)} {t("by", "من")} <bdi>{row.last_reminder.by}</bdi>
            <span className="block text-xs text-foreground/70">{formatWhen(row.last_reminder.at, at, lang)}</span>
          </>
        ) : (
          <span className="text-foreground/50">{t("None yet", "ماكو بعد")}</span>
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
              {t("Reminder", "تذكير")}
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
              {t("Add money", "ضيف فلوس")}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
