"use client";

import { RollingNumber } from "@scheniders/ui/rolling-number";
import { useT } from "@/lib/console-lang";
import { PAPER, ReceiptPaper, type DecidedReceipt } from "./receipt-paper";

const SCALE = 0.42;
const SIZE = { width: PAPER.width * SCALE, height: PAPER.height * SCALE };

/** How many receipts were decided today, by everybody, and the last one decided here on top of the pile. */
export function DonePile({ count, top }: { count: number; top: DecidedReceipt | null }) {
  const t = useT();
  return (
    <section aria-label={t("Done today", "خلصت اليوم")} className="pastel-card hidden items-center justify-between gap-4 overflow-hidden p-4 lg:flex">
      <div>
        <p className="text-[13px] font-semibold text-foreground/70">{t("Done today", "خلصت اليوم")}</p>
        <p className="text-4xl font-extrabold tabular-nums text-foreground" data-testid="done-today">
          <RollingNumber value={count} duration={0.5} />
        </p>
      </div>
      <div aria-hidden="true" className="relative mr-2 shrink-0" style={SIZE}>
        <span className="absolute inset-0 rotate-[5deg] rounded-sm bg-[#f3ecdf] shadow-sm" />
        <span className="absolute inset-0 rotate-[1.5deg] rounded-sm bg-[#faf5ea] shadow-sm" />
        <div data-receipt-pile="" className="absolute inset-0 -rotate-2">
          {top ? (
            <div className="origin-top-left" style={{ transform: `scale(${SCALE})`, width: PAPER.width }}>
              <ReceiptPaper receipt={top} />
            </div>
          ) : (
            <span className="block h-full space-y-2 rounded-sm bg-[#fffdf8] p-3 shadow-sm">
              <span className="ml-auto block h-1.5 w-4/5 rounded-full bg-[#1d1715]/10" />
              <span className="ml-auto block h-1.5 w-1/2 rounded-full bg-[#1d1715]/10" />
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
