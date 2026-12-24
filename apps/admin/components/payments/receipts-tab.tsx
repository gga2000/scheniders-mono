"use client";

import { Check } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useReceiptsQueue } from "@/hooks/use-receipts-queue";
import { useReceiptReads } from "@/hooks/use-receipt-reads";
import { useLiveTick } from "@/hooks/use-live-tick";
import { hasPermission } from "@/lib/admin-permissions";
import { EmptyState } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { ReceiptReadsTop } from "@/components/payments/receipt-reads-top";
import { ReceiptRow } from "@/components/payments/receipt-row";
import { useT } from "@/lib/console-lang";

/**
 * Receipts (Fermi B3, money desk q1-q5): shops pay us by Qi or Zain Cash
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
      ) : data && data.length > 0 ? (
        <div className="space-y-3" data-testid="payments-list">
          {data.map((row) => (
            <ReceiptRow key={row.id} row={row} canDecide={canDecide} canAddMore={canAddMore} myId={user?.id ?? null} now={now} read={readOf.get(row.id)} />
          ))}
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

/** Two receipts' shape while the queue is read: the photo, the shop's lines, the decision, then the three tools. */
function ReceiptsSkeleton() {
  const bar = "rounded-lg bg-foreground/[0.06]";
  return (
    <div className="space-y-3 motion-safe:animate-pulse" aria-busy="true">
      {[0, 1].map((at) => (
        <div key={at} className="pastel-card space-y-3 p-4">
          <div className="flex items-start gap-4">
            <div className={`${bar} h-28 w-24 shrink-0`} />
            <div className="flex-1 space-y-2.5">
              <div className={`${bar} h-5 w-48`} />
              <div className={`${bar} h-4 w-64`} />
              <div className={`${bar} h-4 w-40`} />
            </div>
            <div className={`${bar} h-9 w-56 shrink-0`} />
          </div>
          <div className="grid gap-4 border-t border-[var(--card-border)] pt-3 md:grid-cols-3">
            {[0, 1, 2].map((tool) => (
              <div key={tool} className={`${bar} h-14`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
