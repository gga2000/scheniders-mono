"use client";

import { cn } from "@/lib/utils";
import { formatIQD } from "@/lib/format";
import { useT } from "@/lib/console-lang";
import { METHOD_LABEL, type TopupQueueItem } from "@/lib/topup-queue";

/** A receipt that was decided, as the stamped paper needs it. */
export interface DecidedReceipt extends Pick<TopupQueueItem, "id" | "business_name" | "method" | "transfer_no"> {
  approved: boolean;
  /** What was added, or what the shop said it sent. */
  amount: number;
  /** When the press went through, in ms. */
  at: number;
}

export const PAPER = { width: 236, height: 272 } as const;

/** Torn along the bottom. */
const TEETH = 13;
const TORN = `polygon(0 0, 100% 0, ${Array.from({ length: TEETH * 2 + 1 }, (_, i) => `${100 - (i * 50) / TEETH}% ${i % 2 === 0 ? "100%" : "calc(100% - 9px)"}`).join(", ")})`;

/** A transfer receipt drawn as a slip of paper with its stamp on it. */
export function ReceiptPaper({ receipt, className }: { receipt: DecidedReceipt; className?: string }) {
  const t = useT();
  return (
    <div className={cn("drop-shadow-[0_2px_8px_rgb(29_23_21/0.18)]", className)} style={PAPER}>
      <div className="flex h-full flex-col items-end bg-[#fffdf8] px-5 pt-4 text-right text-[#1d1715]" style={{ clipPath: TORN }}>
        <span className="text-[13px] text-[#1d1715]/65">{METHOD_LABEL[receipt.method]}</span>
        <bdi className="text-[27px] font-extrabold leading-tight tabular-nums">{formatIQD(receipt.amount)}</bdi>
        <bdi title={receipt.business_name ?? undefined} className="name-dir mt-2 max-w-full truncate text-[15px] font-bold">{receipt.business_name ?? t("Shop", "متجر")}</bdi>
        {receipt.transfer_no && <bdi title={receipt.transfer_no} className="max-w-full truncate text-[13px] tabular-nums text-[#1d1715]/65">{receipt.transfer_no}</bdi>}
        <span className="mt-3 w-full border-t-2 border-dashed border-[#1d1715]/15" />
        <span className="flex w-full flex-1 items-center justify-center pb-3">
          <span
            data-stamp={receipt.approved ? "approved" : "refused"}
            className={cn("block -rotate-[9deg] rounded-xl border-4 px-4 py-1.5 text-[26px] font-black leading-snug", receipt.approved ? "border-[#1c7a4a] text-[#1c7a4a]" : "border-[#c9252f] text-[#c9252f]")}
          >
            {receipt.approved ? t("Added", "انقبلت") : t("Refused", "انرفضت")}
          </span>
        </span>
      </div>
    </div>
  );
}
