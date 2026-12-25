"use client";

import { useState } from "react";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { formatIQD } from "@/lib/format";
import type { RequestIds } from "@/lib/request-ids";
import type { NeedsMoneyShop } from "@/lib/needs-money";
import { AddMoneyForm } from "@/components/merchants/detail/add-money-form";
import { useT } from "@/lib/console-lang";

interface NeedsMoneyAddMoneyProps {
  row: NeedsMoneyShop;
  requestIds: RequestIds;
  onDone: () => void;
}

/**
 * Add money by hand from a Needs money row (money desk n4), with the shop
 * page's own form. A hand top-up and an approved receipt are written under
 * different references, so nothing stops the same transfer being added twice:
 * while the shop has a receipt waiting, staff are sent to Receipts first and
 * open the form only on a second, deliberate press.
 */
export function NeedsMoneyAddMoney({ row, requestIds, onDone }: NeedsMoneyAddMoneyProps) {
  const t = useT();
  const [anyway, setAnyway] = useState(false);
  const waiting = row.pending_receipt_iqd ?? 0;
  const shopName = row.business_name ?? `#${row.display_id ?? ""}`;

  if (waiting > 0 && !anyway) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3" data-testid="needs-money-receipt-waiting">
        <p className="flex items-start gap-2 text-[13px] text-foreground">
          <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-amber)]" aria-hidden />
          <span>
            {t(
              `${formatIQD(waiting)} from this shop is waiting on Receipts. Check the receipt there, so the same money is not added twice.`,
              `${formatIQD(waiting)} من هذا المتجر ينتظر بالوصولات. شوف الوصل هناك، حتى نفس الفلوس ما تنضاف مرتين.`,
            )}
          </span>
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Link
            href="/payments"
            className="inline-flex items-center rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-background hover:opacity-90"
          >
            {t("Open Receipts", "افتح الوصولات")}
          </Link>
          <button
            type="button"
            onClick={() => setAnyway(true)}
            className="inline-flex items-center rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-foreground/5"
          >
            {t("Add other money", "ضيف فلوس ثانية")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {waiting > 0 && (
        <p className="text-[13px] text-[var(--ink-amber)]" data-testid="needs-money-receipt-still-waiting">
          {t(
            `${formatIQD(waiting)} from this shop is still waiting on Receipts. Do not add that money here.`,
            `${formatIQD(waiting)} من هذا المتجر بعده ينتظر بالوصولات. لا تضيف هاي الفلوس هنا.`,
          )}
        </p>
      )}
      <AddMoneyForm shopId={row.tenant_id} shopName={shopName} balance={row.balance_iqd} requestIds={requestIds} onDone={onDone} />
    </div>
  );
}
