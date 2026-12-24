"use client";

import { Check } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useReceiptsQueue } from "@/hooks/use-receipts-queue";
import { useReceiptReads } from "@/hooks/use-receipt-reads";
import { useOpenReceipt } from "@/hooks/use-open-receipt";
import { useLiveTick } from "@/hooks/use-live-tick";
import { hasPermission } from "@/lib/admin-permissions";
import { EmptyState } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { ReceiptReadsTop } from "@/components/payments/receipt-reads-top";
import { ReceiptList } from "@/components/payments/receipt-list";
import { ReceiptRow } from "@/components/payments/receipt-row";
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
  const reads = useReceiptReads(canDecide);
  const readOf = new Map(reads.data?.reads.map((read) => [read.id, read]));
  const { data, error, isLoading, isError, isFetching, refetch } = pageRead;
  const desk = useOpenReceipt(data);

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
      {reads.isError && !reads.data && (
        <LoadError compact what={t("the receipts added by themselves", "الوصولات اللي انضافت وحدها")} onRetry={() => reads.refetch()} retrying={reads.isFetching} error={reads.error} />
      )}
      <StaleLine read={reads} what={t("the receipts added by themselves", "الوصولات اللي انضافت وحدها")} kept="list" />
      {reads.data && <ReceiptReadsTop reads={reads.data} canSwitch={canAddMore} now={now} />}

      {isLoading ? (
        <ReceiptsSkeleton />
      ) : data && (data.length > 0 || desk.openId !== null) ? (
        <div className={DESK}>
          <ReceiptList rows={data} openId={desk.openId} myId={user?.id ?? null} now={now} onOpen={desk.open} />
          <div className="min-w-0">
            {desk.seen.map((row) => {
              const shown = row.id === desk.openId;
              return (
                // A receipt left for another one stays drawn out of sight, with what was typed on it.
                <div key={row.id} hidden={!shown}>
                  <ReceiptRow
                    row={row}
                    canDecide={canDecide}
                    canAddMore={canAddMore}
                    myId={user?.id ?? null}
                    now={now}
                    read={readOf.get(row.id)}
                    shown={shown}
                    resting={shown && desk.resting}
                    gone={shown && desk.gone}
                    onDecided={desk.decided}
                    onLeave={desk.leave}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="pastel-card" data-testid="payments-empty">
          <EmptyState icon={Check} title={t("No receipts waiting", "ماكو وصولات تنتظر")}>
            {t("New receipts show up here and in the bell.", "الوصولات الجديدة تطلع هنا وبالجرس.")}
          </EmptyState>
        </div>
      )}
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
