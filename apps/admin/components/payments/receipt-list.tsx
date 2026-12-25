"use client";

import { useEffect, useRef } from "react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import type { DeskReceipt } from "@/lib/receipt-desk";
import { addedAloneWords, type ReceiptRead } from "@/lib/receipt-reads";
import type { TopupQueueItem } from "@/lib/topup-queue";
import { ReceiptListItem } from "@/components/payments/receipt-list-item";
import { SecondLookItem } from "@/components/payments/second-look-item";

/** The list beside the open receipt. */
export const DESK = "grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18.5rem_minmax(0,1fr)]";

const HEAD = "sticky top-0 z-10 border-b border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2.5 text-[13px] font-semibold text-foreground/70";
const LINES = "divide-y divide-[var(--card-border)]";

interface ReceiptListProps {
  waiting: TopupQueueItem[];
  /** Added by themselves, waiting for a person to look again. */
  looks: ReceiptRead[];
  openId: string | null;
  myId: string | null;
  now: number;
  onOpen: (receipt: DeskReceipt) => void;
}

/** The shops waiting for their money, oldest first, then the receipts to look at again, scrolling inside their own column so the open one stays in view. */
export function ReceiptList({ waiting, looks, openId, myId, now, onOpen }: ReceiptListProps) {
  const t = useT();
  const lang = useConsoleLang();
  const boxRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  // The next receipt opens by itself: keep its line in the list's view, under the heading that stays, without moving the page.
  useEffect(() => {
    const box = boxRef.current;
    const line = box?.querySelector<HTMLElement>("[aria-current=true]");
    if (!box || !line) return;
    const above = line.getBoundingClientRect().top - box.getBoundingClientRect().top - (headRef.current?.offsetHeight ?? 0);
    const below = line.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
    if (above < 0) box.scrollTop += above;
    else if (below > 0) box.scrollTop += below;
  }, [openId]);

  return (
    <section
      aria-label={t("Receipts", "الوصولات")}
      className="pastel-card flex max-h-72 flex-col overflow-hidden lg:sticky lg:top-4 lg:max-h-[max(26rem,calc(100vh-18rem))]"
    >
      <div ref={boxRef} className="min-h-0 flex-1 overflow-y-auto" data-testid="payments-list">
        <h2 ref={headRef} className={HEAD}>
          {waiting.length > 0 ? t(`${waiting.length} waiting, oldest first`, `${waiting.length} تنتظر، الأقدم أول`) : t("No shop is waiting", "ماكو متجر ينتظر")}
        </h2>
        <ul className={LINES}>
          {waiting.map((row) => (
            <li key={row.id}>
              <ReceiptListItem row={row} open={row.id === openId} myId={myId} now={now} onOpen={() => onOpen(row)} />
            </li>
          ))}
        </ul>
        {looks.length > 0 && (
          <>
            <h2 className={waiting.length > 0 ? `${HEAD} border-t` : HEAD}>{addedAloneWords(looks.length, lang)}</h2>
            <ul className={LINES}>
              {looks.map((read) => (
                <li key={read.id}>
                  <SecondLookItem read={read} open={read.id === openId} now={now} onOpen={() => onOpen(read)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
