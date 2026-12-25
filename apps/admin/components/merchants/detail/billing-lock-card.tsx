"use client";

import { useState } from "react";
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { Lock, ShoppingBag, Unlock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  isStaffReason,
  MAX_FREE_UNLOCK_DAYS,
  MAX_LOCK_ORDERS_GRANT,
  type BillingLockSnapshot,
} from "@/lib/billing-lock-tools";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { keptRequestIds, requestKey, shopKey } from "@/lib/request-ids";
import { daysAr, formatDay } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { lockOpensWords, lockReasonWords, RENEWAL_OFF_THEN_LOCKS, RENEWAL_OFF_THEN_LOCKS_AR } from "@/lib/billing-lock-label";
import { shopActionKey } from "@/lib/shop-actions";
import { PanelFields, useRereadShop, useWriteFailed } from "./action-ui";
import { postJson } from "@/lib/send-json";

interface BillingLockCardProps {
  merchantId: string;
  lock: BillingLockSnapshot;
  /**
   * Free unlock is for super admins. Support staff may give more orders at
   * the end of a trial only; a store locked for an unpaid month is a super
   * admin's (the database refuses it too).
   */
  canForceUnlock: boolean;
  /**
   * The shop is paused: money does not open the lock and the database refuses
   * a free unlock until the pause lifts (settle_billing_lock, admin_force_unlock).
   */
  shopPaused: boolean;
}

const ORDER_PRESETS = [10, 25, 50];
const UNLOCK_PRESETS = [7, 30];

type Action = { kind: "orders"; orders: number } | { kind: "unlock"; days: number };

/**
 * A locked store (Fermi A1): what the lock is, how many orders it has left
 * before it stops, and the staff tools to give more orders or unlock it for
 * free. After an ended trial the orders left are for the store, the till and
 * the orders the shop types in; an unpaid month limits the storefront alone.
 * Each tool needs a reason and is logged.
 * Free trial days (which also open a store locked at the end of its trial)
 * are under Give free days at the top of the page.
 */
export function BillingLockCard({ merchantId, lock, canForceUnlock, shopPaused }: BillingLockCardProps) {
  const t = useT();
  const lang = useConsoleLang();
  const rereadShop = useRereadShop(merchantId);
  const failed = useWriteFailed(merchantId, t("The store lock was not changed.", "قفل المتجر ما تغيّر."));
  const [reason, setReason] = useState("");
  const [customOrders, setCustomOrders] = useState("");
  const [unlockDays, setUnlockDays] = useState(30);
  // One id per ask: a retry after a lost answer adds the orders or unlocks once.
  const [requestIds] = useState(() => keptRequestIds("lock"));
  const reasonOk = isStaffReason(reason);

  const mutation = useMutation({
    // A shop write: the page's other action buttons wait while it runs.
    mutationKey: shopActionKey(merchantId),
    mutationFn: (action: Action) => {
      const url =
        action.kind === "orders"
          ? `/api/merchants/${merchantId}/lock-orders`
          : `/api/merchants/${merchantId}/force-unlock`;
      const amount = action.kind === "orders" ? action.orders : action.days;
      const request_id = requestIds.idFor(requestKey(shopKey(merchantId), action.kind, amount));
      const body =
        action.kind === "orders"
          ? { orders: action.orders, reason: reason.trim(), request_id }
          : { days: action.days, reason: reason.trim(), request_id };
      return postJson(url, body);
    },
    onSuccess: () => {
      requestIds.done();
      rereadShop();
      setReason("");
      setCustomOrders("");
    },
    onError: failed,
  });
  // Any write on this shop, this card's or another panel's: the tools wait
  // for it, so two writes never run at once (round 21, UX new 3).
  const writing = useIsMutating({ mutationKey: shopActionKey(merchantId) }) > 0;

  const run = (action: Action) => {
    if (writing || !reasonOk) return;
    mutation.mutate(action);
  };

  const customOrdersN = Number(customOrders);
  const customOrdersOk =
    Number.isInteger(customOrdersN) && customOrdersN >= 1 && customOrdersN <= MAX_LOCK_ORDERS_GRANT;
  const ordersLeft = lock.orders_left ?? 0;
  const paused = ordersLeft <= 0;
  // An ended trial counts every new order; an unpaid month only the storefront's.
  const everyOrder = lock.reason === "trial_ended";
  const disabled = writing || !reasonOk;
  const canGiveOrders = lock.reason !== "unpaid" || canForceUnlock;

  const chip = (selected: boolean) =>
    cn(
      "rounded-lg px-3 py-1.5 text-[13px] font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50",
      selected ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
    );

  return (
    <section className="pastel-card border-l-4 border-l-rose-600 p-5" data-testid="billing-lock-card" aria-label={t("Store locked", "المتجر مقفول")}>
      <div className="mb-4 flex items-start justify-between gap-6">
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-red)]">
            <Lock className="h-4 w-4" aria-hidden />
            {t("Store locked", "المتجر مقفول")}
          </p>
          <p className="mt-1 text-[22px] font-semibold text-foreground">
            {lock.reason ? lockReasonWords(lock.reason, lang) : t("Locked", "مقفول")}
          </p>
          <p className="mt-1 text-[13px] text-foreground/70">
            {lock.since && (lang === "ar" ? <>من {formatDay(lock.since, undefined, "ar")} · </> : <>Since {formatDay(lock.since)} · </>)}
            {lockOpensWords(lock.price_iqd, shopPaused, lock.renewal_off, canForceUnlock, lang)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="flex items-center justify-end gap-1.5 text-[13px] text-foreground/70">
            <ShoppingBag className="h-4 w-4" aria-hidden />
            {everyOrder ? t("Orders left", "الطلبات الباقية") : t("Store orders left", "طلبات المتجر الباقية")}
          </p>
          <p
            className={cn(
              "mt-1 text-[22px] font-semibold tabular-nums",
              paused ? "text-[var(--ink-red)]" : "text-foreground",
            )}
          >
            {ordersLeft}
            <span className="ml-1 text-[15px] font-medium text-foreground/70">/ {lock.allowance}</span>
          </p>
          <p className="mt-1 text-[13px] text-foreground/70">
            {everyOrder
              ? paused
                ? t("No new orders until it pays", "ماكو طلبات جديدة لحد ما يدفع")
                : t("Then new orders stop", "بعدين الطلبات الجديدة توكف")
              : paused
                ? t("Storefront paused", "واجهة المتجر متوقفة")
                : t("Then the storefront pauses", "بعدين واجهة المتجر تتوقف")}
          </p>
        </div>
      </div>

      <p className="mb-4 text-[13px] text-foreground/70">
        {everyOrder
          ? t(
              "Orders, shipping, labels, export and paying stay open for the merchant. A new order from the store, the till or typed in takes one of the orders left. Everything else shows the lock screen.",
              "الطلبات والشحن والملصقات والتصدير والدفع تبقى مفتوحة للتاجر. كل طلب جديد من المتجر أو الكاشير أو اللي يكتبه ياخذ واحد من الطلبات الباقية. كل شي ثاني تطلع بيه شاشة القفل.",
            )
          : t(
              "Orders, shipping, labels, export and paying stay open for the merchant. Everything else shows the lock screen.",
              "الطلبات والشحن والملصقات والتصدير والدفع تبقى مفتوحة للتاجر. كل شي ثاني تطلع بيه شاشة القفل.",
            )}
      </p>

      {canGiveOrders ? (
        <PanelFields busy={writing}>
          <StaffReasonInput
            value={reason}
            onChange={setReason}
            placeholder={t("Why? (needed for both tools, saved in the log)", "ليش؟ (لازم للأداتين، ينحفظ بالسجل)")}
            className="mb-4"
          />

          <div className="space-y-4">
            <div>
              <p className="mb-2 text-[13px] font-medium text-foreground">
                {everyOrder ? t("Give more orders", "ضيف طلبات") : t("Give more store orders", "ضيف طلبات للمتجر")}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {ORDER_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={disabled}
                    onClick={() => run({ kind: "orders", orders: n })}
                    className={chip(false)}
                  >
                    + {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={MAX_LOCK_ORDERS_GRANT}
                  value={customOrders}
                  onChange={(e) => setCustomOrders(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && customOrdersOk && run({ kind: "orders", orders: customOrdersN })}
                  placeholder={t("Other", "غيره")}
                  aria-label={t("Number of store orders", "عدد طلبات المتجر")}
                  className="w-24 rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-1.5 text-[13px] tabular-nums outline-none focus:border-foreground/40"
                />
                <button
                  type="button"
                  aria-label={t("Give these store orders", "انطي هاي الطلبات")}
                  onClick={() => run({ kind: "orders", orders: customOrdersN })}
                  disabled={disabled || !customOrdersOk}
                  className={chip(false)}
                >
                  {t("Give", "انطي")} {customOrdersOk ? customOrdersN : ""}
                </button>
              </div>
            </div>

            {canForceUnlock && shopPaused && (
              <p className="text-[13px] text-foreground/70" data-testid="billing-lock-paused">
                {t("Unlock free works once the pause lifts.", "الفتح المجاني يشتغل أول ما ينشال الإيقاف.")}
              </p>
            )}
            {canForceUnlock && !shopPaused && (
              <div>
                <p className="mb-2 text-[13px] font-medium text-foreground">{t("Unlock free (no charge)", "افتح مجاناً (بلا فلوس)")}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {UNLOCK_PRESETS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setUnlockDays(d)}
                      aria-pressed={unlockDays === d}
                      className={chip(unlockDays === d)}
                    >
                      {t(`${d} days`, daysAr(d))}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={disabled || unlockDays < 1 || unlockDays > MAX_FREE_UNLOCK_DAYS}
                    onClick={() => run({ kind: "unlock", days: unlockDays })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Unlock className="h-4 w-4" aria-hidden />
                    {t(`Unlock for ${unlockDays} days`, `افتح لمدة ${daysAr(unlockDays)}`)}
                  </button>
                </div>
                <p className="mt-1.5 text-[13px] text-foreground/70">
                  {t("Opens free time with no wallet charge.", "يفتح وقت مجاني بلا سحب من المحفظة.")}{" "}
                  {lock.renewal_off
                    ? t(RENEWAL_OFF_THEN_LOCKS, RENEWAL_OFF_THEN_LOCKS_AR)
                    : t("When it ends, renewal charges the wallet as usual.", "من يخلص، التجديد يسحب من المحفظة مثل العادة.")}
                </p>
              </div>
            )}
          </div>
        </PanelFields>
      ) : (
        <p className="text-[13px] font-medium text-[var(--ink-red)]" data-testid="billing-lock-super-admin-only">
          {t(
            "A store locked for an unpaid month gets more orders or a free unlock from a super admin.",
            "المتجر المقفول على شهر ما مدفوع ياخذ طلبات زيادة أو فتح مجاني من السوبر أدمن بس.",
          )}
        </p>
      )}

      {mutation.isError && (
        <p role="alert" className="mt-3 text-[13px] font-medium text-[var(--ink-red)]">
          {mutation.error.message}
        </p>
      )}
    </section>
  );
}
