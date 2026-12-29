"use client";

import type { ReactNode } from "react";
import { Check, CreditCard, Smartphone, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatIQD, formatSignedIQD } from "@/lib/format";
import { appNote, CLOSE_APP_NAME, likelyReceipts, type CloseApp, type DayClose, type DayReceipt } from "@/lib/money-close";
import { IconTile } from "@/components/shared/kit";
import { CloseReceipts } from "./close-receipts";
import { OpenReceipt } from "./open-receipt";

const ICON: Record<CloseApp, LucideIcon> = { qi: CreditCard, zain: Smartphone };

/** One line of the sum: what it is on the left, its amount on the right, so the digits of all three stand under each other. */
export const CLOSE_LINE = "flex min-h-11 items-center justify-between gap-3 px-3";
export const CLOSE_LABEL = "shrink-0 text-[13px] text-foreground/70";
export const CLOSE_AMOUNT = "text-[17px] font-semibold tabular-nums text-foreground";

/** One app on one day, as a sum on paper: our receipts, what the app says, the difference, what explains it, and the receipts one by one. */
export function CloseAppCard({
  app,
  day,
  receipts,
  gap,
  otherGap,
  early,
  closing = false,
  problem,
  children,
}: {
  app: CloseApp;
  day: DayClose;
  /** The whole day's: the card shows its own app's. */
  receipts: DayReceipt[];
  /** Null until the app's figure is typed. */
  gap: number | null;
  otherGap: number | null;
  /** The day was closed before it was over. */
  early: boolean;
  /** The day is being closed: the card beside this one says which receipts still wait. */
  closing?: boolean;
  /** What is wrong with the typed figure, under it, with the id its box names. */
  problem?: { id: string; words: string } | null;
  /** The line of what the app says: a box to type in, or the figure it was closed with. */
  children: ReactNode;
}) {
  const t = useT();
  const ours = day.ours[app];
  const mine = receipts.filter((receipt) => receipt.app === app);
  const likely = likelyReceipts(mine, gap);
  const note = appNote({ app, gap, otherGap, receipts: mine, early, closing }, useConsoleLang());
  return (
    <div className="flex flex-col rounded-2xl border border-[var(--card-border)] p-2" data-testid={`close-${app}`}>
      <div className="flex items-center gap-2.5 px-3 pb-2 pt-3">
        <IconTile icon={ICON[app]} tone="grey" />
        <span className="text-[15px] font-semibold text-foreground">{CLOSE_APP_NAME[app]}</span>
      </div>
      <div className={CLOSE_LINE}>
        <span className={CLOSE_LABEL}>{t("Our receipts", "وصولاتنا")}</span>
        <span className={CLOSE_AMOUNT}>{formatIQD(ours.in_iqd)}</span>
      </div>
      {children}
      <div className={cn(CLOSE_LINE, "mt-1")}>
        <span className={CLOSE_LABEL}>{t("Difference", "الفرق")}</span>
        {gap === null && <span className="h-0.5 w-2.5 rounded-full bg-foreground/30" aria-hidden />}
        {gap === 0 && (
          <span className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink-green)]">
            <Check className="h-4 w-4" strokeWidth={2.75} aria-hidden />
            {t("Matches", "مطابق")}
          </span>
        )}
        {gap !== null && gap !== 0 && <span className={cn(CLOSE_AMOUNT, "text-[var(--ink-amber)]")}>{formatSignedIQD(gap)}</span>}
      </div>
      {problem && (
        <p id={problem.id} className="name-dir mt-1 rounded-xl bg-red-500/10 px-3 py-2 text-[13px] text-[var(--ink-red)]">
          {problem.words}
        </p>
      )}
      {note && !problem && (
        <div className={cn("mt-1 grid justify-items-start gap-2 rounded-xl px-3 py-2 text-[13px]", gap ? "bg-amber-500/12 text-[var(--ink-amber)]" : "bg-foreground/[0.04] text-foreground/75")}>
          <p className="name-dir text-pretty">{note.words}</p>
          {note.receipt && <OpenReceipt receipt={note.receipt} inWords />}
        </div>
      )}
      <CloseReceipts receipts={mine} likely={likely} day={day.day} />
    </div>
  );
}
