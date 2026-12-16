"use client";

import { Check, Loader2 } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useReceiptsQueue } from "@/hooks/use-receipts-queue";
import { useLiveTick } from "@/hooks/use-live-tick";
import { hasPermission } from "@/lib/admin-permissions";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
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
  const { data, error, isLoading, isError, isFetching, refetch } = pageRead;

  if (isError && !data) {
    return <LoadError compact what={t("the payments", "الدفعات")} shows="list" onRetry={() => refetch()} retrying={isFetching} error={error} />;
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-foreground/70 max-w-2xl">
        {t(
          "Shops paid us by transfer and sent the receipt. Check the money arrived, then add what came in. A payment that covers the plan opens a locked shop at once, or a paused one once its pause lifts, unless its renewal is off (its row says so). Refuse with a reason and the shop can send again.",
          "المتاجر حوّلتلنا فلوس ودزّت الوصل. شوف الفلوس وصلت، وبعدين ضيف اللي وصل. الدفعة اللي تغطي الخطة تفتح المتجر المقفول فوراً، أو المتوقف مؤقتاً أول ما ينشال الإيقاف، إلا إذا التجديد مطفي (السطر مالته يكول). ارفض مع سبب والمتجر يكدر يدز مرة ثانية.",
        )}
      </p>
      <StaleLine read={pageRead} what={t("the payments", "الدفعات")} kept="list" />

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-foreground/70">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : data && data.length > 0 ? (
        <div className="space-y-3" data-testid="payments-list">
          {data.map((row) => (
            <ReceiptRow key={row.id} row={row} canDecide={canDecide} canAddMore={canAddMore} myId={user?.id ?? null} now={now} />
          ))}
        </div>
      ) : (
        <div className="pastel-card flex flex-col items-center gap-2 py-14 text-center" data-testid="payments-empty">
          <Check className="w-6 h-6 text-[var(--ink-green)]" />
          <p className="text-sm font-semibold text-foreground">{t("No receipts waiting", "ماكو وصولات تنتظر")}</p>
          <p className="text-xs text-foreground/70">{t("New receipts show up here and in the bell.", "الوصولات الجديدة تطلع هنا وبالجرس.")}</p>
        </div>
      )}
    </div>
  );
}
