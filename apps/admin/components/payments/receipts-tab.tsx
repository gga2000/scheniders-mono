"use client";

import { Check } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useReceiptsQueue } from "@/hooks/use-receipts-queue";
import { useOpenReceipt } from "@/hooks/use-open-receipt";
import { useDoneReceipts } from "@/hooks/use-done-receipts";
import { useLiveTick } from "@/hooks/use-live-tick";
import { hasPermission } from "@/lib/admin-permissions";
import { EmptyState } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { ReceiptList } from "@/components/payments/receipt-list";
import { ReceiptRow } from "@/components/payments/receipt-row";
import { DonePile } from "@/components/payments/stamp/done-pile";
import { StampedReceipt } from "@/components/payments/stamp/stamped-receipt";
import { useT } from "@/lib/console-lang";

const DESK = "grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18.5rem_minmax(0,1fr)]";

/**
 * Receipts (Fermi B3, money desk q1-q5; the photo beside the decision, Ali's
 * yes on the ideas board): the waiting ones in a short list, the open one
 * beside it, the oldest first. Shops pay us by Qi or Zain Cash
 * transfer and upload the receipt. Staff check the money arrived, then add
 * what came in to the shop's wallet (a payment that covers the plan opens a
 * locked shop at once, a paused one once its pause lifts, unless its renewal
 * is off: then no money opens it, and its row says so), or refuse and say
 * why; the shop reads the reason and can send again. The bell reads the same
 * queue (TOPUP_QUEUE_KEY).
 */
export function ReceiptsTab() {
  const t = useT();
  const { role, user } = useAdminAuth();
  const canDecide = role ? hasPermission(role, "check_payments") : false;
  const canAddMore = role ? hasPermission(role, "top_up_wallet") : false;
  const now = useLiveTick(30_000);
  const pageRead = useReceiptsQueue();
  const { data, error, isLoading, isError, isFetching, refetch } = pageRead;
  const desk = useOpenReceipt(data);
  const done = useDoneReceipts();
  const pile = done.count !== null && <DonePile count={done.count} top={done.top} />;

  if (isError && !data) {
    return <LoadError compact what={t("the payments", "الدفعات")} shows="list" onRetry={() => refetch()} retrying={isFetching} error={error} />;
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-foreground/70 max-w-2xl">
        {t(
          "Check the money arrived, then add what came in. A payment that covers the plan opens a locked shop at once, unless its renewal is off. Refuse with a reason and the shop can send again.",
          "شوف الفلوس وصلت، وبعدين ضيف اللي وصل. الدفعة اللي تغطي الخطة تفتح المتجر المقفول فوراً، إلا إذا التجديد مطفي. ارفض مع سبب والمتجر يكدر يدز مرة ثانية.",
        )}
      </p>
      <StaleLine read={pageRead} what={t("the payments", "الدفعات")} kept="list" />

      {isLoading ? (
        <ReceiptsSkeleton />
      ) : data && (data.length > 0 || desk.openId !== null) ? (
        <div className={DESK}>
          <div className="space-y-4 lg:sticky lg:top-4">
            <ReceiptList rows={data} openId={desk.openId} myId={user?.id ?? null} now={now} onOpen={desk.open} />
            {pile}
          </div>
          <div className="min-w-0">
            {desk.seen.map((row) => {
              const shown = row.id === desk.openId;
              return (
                // A receipt left for another one stays drawn out of sight, with what was typed on it.
                <div key={row.id} hidden={!shown} data-receipt={row.id}>
                  <ReceiptRow
                    row={row}
                    canDecide={canDecide}
                    canAddMore={canAddMore}
                    myId={user?.id ?? null}
                    now={now}
                    shown={shown}
                    resting={shown && desk.resting}
                    gone={shown && desk.gone}
                    onDecided={(id, decision) => {
                      if (decision) done.stamp(row, decision);
                      return desk.decided(id);
                    }}
                    onLeave={desk.leave}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={pile ? DESK : undefined}>
          {pile}
          <div className="pastel-card" data-testid="payments-empty">
            <EmptyState icon={Check} title={t("No receipts waiting", "ماكو وصولات تنتظر")}>
              {t("New receipts show up here and in the bell.", "الوصولات الجديدة تطلع هنا وبالجرس.")}
            </EmptyState>
          </div>
        </div>
      )}
      {done.flights.map((flight) => (
        <StampedReceipt key={flight.receipt.id} flight={flight} onLanded={() => done.land(flight.receipt)} />
      ))}
    </div>
  );
}

/** The desk's shape while the queue is read: the list, then the photo beside the shop's lines and the decision. */
function ReceiptsSkeleton() {
  const bar = "rounded-lg bg-foreground/[0.06]";
  return (
    <div className={`${DESK} motion-safe:animate-pulse`} aria-busy="true">
      <div className="pastel-card space-y-5 p-4">
        {[0, 1, 2, 3].map((line) => (
          <div key={line} className="space-y-2">
            <div className={`${bar} h-4 w-40`} />
            <div className={`${bar} h-4 w-full`} />
          </div>
        ))}
      </div>
      <div className="pastel-card grid gap-5 p-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className={`${bar} h-[max(26rem,calc(100vh-20rem))]`} />
        <div className="space-y-4">
          <div className={`${bar} h-5 w-48`} />
          <div className={`${bar} h-8 w-40`} />
          <div className={`${bar} h-4 w-64 max-w-full`} />
          {[0, 1, 2].map((tool) => (
            <div key={tool} className={`${bar} h-16`} />
          ))}
        </div>
      </div>
    </div>
  );
}
