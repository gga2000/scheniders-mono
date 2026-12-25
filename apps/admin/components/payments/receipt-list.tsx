"use client";

import { useEffect, useRef } from "react";
import type { TopupQueueItem } from "@/lib/topup-queue";
import { ReceiptListItem } from "@/components/payments/receipt-list-item";
import { useT } from "@/lib/console-lang";

interface ReceiptListProps {
  rows: TopupQueueItem[];
  openId: string | null;
  myId: string | null;
  now: number;
  onOpen: (row: TopupQueueItem) => void;
}

/** The receipts waiting, oldest first, scrolling inside their own column so the open one stays in view. */
export function ReceiptList({ rows, openId, myId, now, onOpen }: ReceiptListProps) {
  const t = useT();
  const boxRef = useRef<HTMLUListElement>(null);

  // The next receipt opens by itself: keep its line in the list's view, without moving the page.
  useEffect(() => {
    const box = boxRef.current;
    const line = box?.querySelector<HTMLElement>("[aria-current=true]");
    if (!box || !line) return;
    const above = line.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const below = above + line.offsetHeight - box.clientHeight;
    if (above < 0) box.scrollTop += above;
    else if (below > 0) box.scrollTop += below;
  }, [openId]);

  return (
    <section
      aria-label={t("Receipts waiting", "الوصولات اللي تنتظر")}
      className="pastel-card flex max-h-72 flex-col overflow-hidden lg:sticky lg:top-4 lg:max-h-[max(26rem,calc(100vh-18rem))]"
    >
      <h2 className="border-b border-[var(--card-border)] px-4 py-2.5 text-[13px] font-semibold text-foreground/70">
        {t(`${rows.length} waiting, oldest first`, `${rows.length} تنتظر، الأقدم أول`)}
      </h2>
      <ul ref={boxRef} className="min-h-0 flex-1 divide-y divide-[var(--card-border)] overflow-y-auto" data-testid="payments-list">
        {rows.map((row) => (
          <li key={row.id}>
            <ReceiptListItem row={row} open={row.id === openId} myId={myId} now={now} onOpen={() => onOpen(row)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
