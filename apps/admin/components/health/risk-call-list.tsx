"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { EmptyState } from "@/components/shared/kit";
import { useCan } from "@/hooks/use-admin-auth";
import { useStaffTexts } from "@/hooks/use-staff-texts";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { SHOPS_AR, countAr, formatCount } from "@/lib/format";
import { HEALTH_KEY, RISK_LISTED_FROM, RISK_POINTS, RISK_RED_FROM, callOrder, type ShopAtRisk } from "@/lib/shops-at-risk";
import { RiskCallRow } from "./risk-call-row";

/**
 * The shops at risk as a call list: the ones nobody rang today, worst first,
 * then the ones rung today with who rang and how it went.
 */
export function RiskCallList({ shops }: { shops: ShopAtRisk[] }) {
  const t = useT();
  const ar = useConsoleLang() === "ar";
  const canLog = useCan()("handle_support");
  const { overrides } = useStaffTexts();
  const queryClient = useQueryClient();
  // More than one may be open: ringing the next shop must not throw away a call not logged yet.
  const [open, setOpen] = useState<ReadonlyMap<string, boolean>>(new Map());
  const { toCall, called } = callOrder(shops, open);
  const p = RISK_POINTS;

  const onOpen = (shop: ShopAtRisk) => {
    setOpen((now) => (now.has(shop.tenant_id) ? now : new Map(now).set(shop.tenant_id, shop.called_today !== null)));
    // A teammate may have rung this shop in the last minute: the panel then says so.
    void queryClient.invalidateQueries({ queryKey: HEALTH_KEY });
  };
  const onClose = (shopId: string) =>
    setOpen((now) => {
      const next = new Map(now);
      next.delete(shopId);
      return next;
    });
  const row = (shop: ShopAtRisk) => (
    <RiskCallRow
      key={shop.tenant_id}
      shop={shop}
      overrides={overrides}
      canLog={canLog}
      open={open.has(shop.tenant_id)}
      onOpen={() => onOpen(shop)}
      onClose={() => onClose(shop.tenant_id)}
    />
  );

  if (shops.length === 0) {
    return (
      <div className="pastel-card">
        <EmptyState icon={CheckCircle2} title={t("No shops at risk", "ماكو متجر بخطر")}>
          {t(
            "No shop meets a risk rule: a low wallet, a lock, a hold, or no orders in 30 days.",
            "ماكو متجر عليه علامة خطر: محفظة قليلة، قفل، توقيف، أو ماكو طلبات من 30 يوم.",
          )}
        </EmptyState>
      </div>
    );
  }

  return (
    <section aria-labelledby="risk-to-call" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="risk-to-call" className="text-[17px] font-semibold text-foreground">
          {toCall.length > 0
            ? ar
              ? `باقي ${toCall.length === 1 ? "متجر واحد" : countAr(toCall.length, SHOPS_AR)} للاتصال`
              : `${formatCount(toCall.length)} ${toCall.length === 1 ? "shop" : "shops"} to call`
            : t("Every shop was called today", "كل المتاجر صار وياها اتصال اليوم")}
        </h2>
        <p
          className="text-[13px] text-foreground/70"
          title={t(
            `Wallet under its alert amount: ${p.wallet_low}. Locked: ${p.locked_unpaid}. No orders in 30 days: ${p.no_orders}. On hold: ${p.on_hold}.`,
            `المحفظة تحت حد التنبيه: ${p.wallet_low}. مقفول: ${p.locked_unpaid}. ماكو طلبات من 30 يوم: ${p.no_orders}. موقوف: ${p.on_hold}.`,
          )}
        >
          {t(
            `Worst first. Listed from ${RISK_LISTED_FROM} points, red from ${RISK_RED_FROM}.`,
            `الأخطر أول. يطلع من ${RISK_LISTED_FROM} نقاط، وأحمر من ${RISK_RED_FROM}.`,
          )}
        </p>
      </div>
      {/* One list: a shop that moves to the called ones stays the same row. */}
      <ul className="space-y-2.5">
        {toCall.map(row)}
        {called.length > 0 && toCall.length > 0 && (
          <li key="called" className="pb-0.5 pt-3">
            <h3 className="text-[15px] font-semibold text-foreground/80">
              {ar ? `صار وياها اتصال اليوم: ${countAr(called.length, SHOPS_AR)}` : `Called today: ${formatCount(called.length)}`}
            </h3>
          </li>
        )}
        {called.map(row)}
      </ul>
    </section>
  );
}
