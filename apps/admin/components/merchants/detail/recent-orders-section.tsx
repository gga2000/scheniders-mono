"use client";

import { Loader2 } from "lucide-react";
import { useMerchantRecentOrders, type RecentOrder } from "@/hooks/use-merchant-detail";
import { cn } from "@/lib/utils";
import { formatIQD, formatWhen } from "@/lib/format";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { REFUND_ORDER_WORDS, type RefundOrderStatus } from "@scheniders/shared/refund-words";

interface RecentOrdersSectionProps {
  merchantId: string;
  limit?: number;
}

type Tone = "neutral" | "moving" | "done" | "lost";

/** When the order came in, how many items, and the customer's phone, on one line. */
function orderLine(o: RecentOrder, lang: ConsoleLang = "en"): string {
  const items = o.items_count ? ` · ${itemsWord(o.items_count, lang)}` : "";
  return `${formatWhen(o.created_at, new Date(), lang)}${items}${o.customer_phone ? ` · ${o.customer_phone}` : ""}`;
}

/** "1 item", "3 items"; in Arabic "قطعة"، "قطعتين"، "3 قطع"، "12 قطعة". */
function itemsWord(n: number, lang: ConsoleLang): string {
  if (lang !== "ar") return `${n} ${n === 1 ? "item" : "items"}`;
  if (n === 1) return "قطعة";
  if (n === 2) return "قطعتين";
  if (n >= 3 && n <= 10) return `${n} قطع`;
  return `${n} قطعة`;
}

/**
 * Each order status in words, with one of four tones. Every status a shop's
 * orders can hold has a word (a test checks it against the shared list,
 * STATUS_TO_STAGE): "suspended" and "refund_delivered" were printed raw
 * (round 18). The words are the merchant's own order list's, so staff and the
 * merchant name an order alike; "In transit" as on Home. The Arabic words are
 * the merchant app's (apps/platform lib/order-status-labels.ts).
 */
export const ORDER_STATUS: Readonly<Record<string, { word: string; ar: string; tone: Tone }>> = {
  new: { word: "New", ar: "جديد", tone: "neutral" },
  contacted: { word: "Contacted", ar: "تم الاتصال", tone: "neutral" },
  no_response: { word: "No answer", ar: "لم يرد", tone: "neutral" },
  pending_checkout: { word: "Checkout not finished", ar: "متروكة", tone: "neutral" },
  suspended: { word: "Suspended", ar: "معلق", tone: "neutral" },
  confirmed: { word: "Confirmed", ar: "مؤكد", tone: "moving" },
  in_transit: { word: "In transit", ar: "قيد التوصيل", tone: "moving" },
  return_pending: { word: "Coming back", ar: "قيد الاسترجاع", tone: "moving" },
  delivered: { word: "Delivered", ar: "تم التوصيل", tone: "done" },
  completed: { word: "Completed", ar: "مكتمل", tone: "done" },
  cancelled: { word: "Cancelled", ar: "ملغي", tone: "lost" },
  rejected: { word: "Rejected", ar: "مرفوض", tone: "lost" },
  refund_delivered: { word: "Refund delivered", ar: "تم الاسترجاع", tone: "lost" },
};

/**
 * A refund order (is_return) in the merchant's own refund words, so staff on
 * the phone never read a refund on its way to the customer as a sale on its
 * way out (round 19): "In transit" at -44,750 IQD was a courier collecting.
 * The words are the merchant's own (@scheniders/shared/refund-words, which
 * the merchant app's list reads); any other status reads as above.
 */
const REFUND_TONE: Readonly<Record<RefundOrderStatus, Tone>> = {
  return_pending: "moving",
  in_transit: "moving",
  refund_delivered: "lost",
  refund_failed: "lost",
  rejected: "lost",
};
const isRefundStatus = (status: string): status is RefundOrderStatus => Object.hasOwn(REFUND_TONE, status);

/** An order's status in words: a refund order's own words first. */
export function orderStatus(
  order: Pick<RecentOrder, "status" | "is_return">,
  lang: ConsoleLang = "en",
): { word: string; tone: Tone } {
  if (order.is_return && isRefundStatus(order.status)) {
    return { word: REFUND_ORDER_WORDS[lang][order.status], tone: REFUND_TONE[order.status] };
  }
  const known = ORDER_STATUS[order.status];
  if (known) return { word: lang === "ar" ? known.ar : known.word, tone: known.tone };
  return { word: order.status.replace(/_/g, " "), tone: "neutral" };
}

const TONE: Record<Tone, string> = {
  neutral: "bg-foreground/[0.06] text-foreground/70",
  moving: "bg-amber-500/15 text-[var(--ink-amber)] dark:bg-amber-400/15",
  done: "bg-emerald-500/15 text-[var(--ink-green)] dark:bg-emerald-400/15",
  lost: "bg-rose-500/15 text-[var(--ink-red)] dark:bg-rose-400/15",
};

export function RecentOrdersSection({ merchantId, limit = 5 }: RecentOrdersSectionProps) {
  const ordersRead = useMerchantRecentOrders(merchantId, limit);
  const { data, isLoading, isError, error, refetch, isFetching } = ordersRead;
  const orders = data?.orders ?? [];
  const lang = useConsoleLang();
  const t = useT();
  const what = t("the latest orders", "آخر الطلبات");
  const noName = t("No name", "بلا اسم");

  return (
    <section className="pastel-card p-5" aria-label={t("Latest orders", "آخر الطلبات")}>
      <h2 className="mb-3 text-[15px] font-semibold text-foreground">{t("Latest orders", "آخر الطلبات")}</h2>
      <StaleLine read={ordersRead} what={what} kept="list" className="mb-2" />
      {isLoading ? (
        <div className="flex justify-center py-6 text-foreground/70">
          <Loader2 className="h-4 w-4 animate-spin" aria-label={t("Loading orders", "دا نحمّل الطلبات")} />
        </div>
      ) : isError && !data ? (
        <LoadFailedLine className="py-4" what={what} error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : orders.length === 0 ? (
        <p className="py-4 text-[13px] text-foreground/70">{t("No orders yet.", "ماكو طلبات بعد.")}</p>
      ) : (
        <ul className="divide-y divide-[var(--card-border)]">
          {orders.map((o) => {
            const status = orderStatus(o, lang);
            const line = orderLine(o, lang);
            return (
              <li key={o.id} className="flex items-center gap-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="name-dir truncate text-[15px] font-medium text-foreground" title={o.customer_name ?? noName}>
                    {o.customer_name ?? noName}
                  </p>
                  <p className="truncate text-[13px] text-foreground/70" title={line}>
                    {line}
                  </p>
                </div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-medium", TONE[status.tone])}>
                  {status.word}
                </span>
                <p className="w-28 shrink-0 text-right text-[15px] font-semibold tabular-nums text-foreground">
                  {formatIQD(o.total_iqd)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
