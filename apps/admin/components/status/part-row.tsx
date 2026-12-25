"use client";

import {
  BellRing,
  Clock,
  ListChecks,
  MessageCircle,
  ReceiptText,
  ShoppingCart,
  Store,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { IconTile, SlotStrip, StripCard, ToneChip, type Tone } from "@/components/shared/kit";
import { useConsoleLang } from "@/lib/console-lang";
import { spanWords } from "@/lib/format";
import { checkoutFaultWords, factLine, PART_WORDS, STATE_TONE, stateWord, type Part, type PartState } from "@/lib/system-status";
import { readDetail, slotState, type BoardPart } from "@/lib/system-status-board";
import { partHelp } from "@/lib/system-status-help";
import { cn } from "@/lib/utils";
import { PartHelpLine } from "./part-help";

export const PART_ICON: Record<Part, LucideIcon> = {
  orders: ShoppingCart,
  store: Store,
  prime: Truck,
  hourly_jobs: Clock,
  admin_lists: ListChecks,
  receipts: ReceiptText,
  phone_alerts: BellRing,
  whatsapp: MessageCircle,
};

/** Colour only where a person must look: a running part is grey on its tile and strip, green only on its chip. */
function rowTone(state: PartState | null): Tone {
  if (state === "down") return "red";
  if (state === "warn") return "amber";
  return "grey";
}

/**
 * The row grid, shared with the time line above the rows so the strips line
 * up with it. On a wide card one line: icon, name, 24 hours, state, fact. On
 * a phone (where the red alert opens this page) the name keeps the line, its
 * fact stands under it and the strip goes below both.
 */
export const ROW_GRID =
  "grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0 @min-[780px]:grid-cols-[40px_minmax(160px,250px)_minmax(0,1fr)_136px_minmax(120px,160px)]";

/** A part's row on the page, for the band's links to it. */
export function partRowId(part: Part): string {
  return `part-${part}`;
}

/** What a red or amber row needs to say its next step. */
export interface RowHelp {
  superAdmin: boolean;
  /** The demo store's address, or null when there is none. */
  demoStore: string | null;
  /** One line per stopped job, as the bell writes them. */
  jobLines: string[];
}

/** One part of Fermi: what it is, its last 24 hours, its state now, the one fact behind it and, when it is red or amber, what to do. */
export function PartRow({ part, row, labels, nowMs, help }: { part: Part; row: BoardPart | null; labels: string[]; nowMs: number; help: RowHelp }) {
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const [name, what] = PART_WORDS[part][lang];
  const state = row?.state ?? null;
  const detail = row ? readDetail(row.detail) : null;
  const tone = rowTone(state);

  const chip =
    row === null ? (
      <ToneChip tone="grey">{ar ? "ما انفحص بعد" : "Not checked yet"}</ToneChip>
    ) : (
      <ToneChip tone={STATE_TONE[row.state]} title={row.fact}>
        <span className="name-dir">{detail ? stateWord(row.state, detail, lang) : stateWord(row.state, { code: "check_failed" }, lang)}</span>
      </ToneChip>
    );
  const next = detail && (state === "down" || state === "warn") ? partHelp(detail, { lang, superAdmin: help.superAdmin, demoStore: help.demoStore }) : null;
  // What went wrong word for word, small under what it means: whoever fixes it starts there.
  const said =
    part === "hourly_jobs" ? help.jobLines : detail?.code === "store_no_checkout" ? [`${ar ? "الخلل" : "The fault"}: ${checkoutFaultWords(detail.error, lang)}`] : [];
  // A row stored before its detail changed shape still says what it saw, in English.
  const fact = row === null ? (ar ? "أول فحص خلال 5 دقايق" : "first check within 5 min") : detail ? factLine(detail, lang, nowMs) : row.fact;

  const slots = (row?.slots ?? Array.from({ length: 96 }, () => null)).map((s, i) => ({ state: slotState(s), label: labels[i] ?? "" }));
  const downSlots = slots.filter((s) => s.state === "down").length;
  const down = spanWords(downSlots * 15, lang);
  const summary = ar
    ? `${name}، آخر 24 ساعة: ${downSlots === 0 ? "ما وكف" : `واكف ${down}`}`
    : `${name}, last 24 hours: ${downSlots === 0 ? "never down" : `down for ${down}`}`;

  return (
    // On a phone 4 px less at each side: 96 bars of the same width need all of it.
    <StripCard tone={tone} alarm={state === "down"} as="li" innerClassName={cn(ROW_GRID, "px-3 @min-[780px]:px-4")}>
      <div className="row-span-2 @min-[780px]:row-span-1">
        <IconTile icon={PART_ICON[part]} tone={state === "off" ? "grey" : tone} />
      </div>
      <div id={partRowId(part)} className="col-start-2 row-start-1 min-w-0 scroll-mt-24">
        <p className="truncate text-[15px] font-semibold text-foreground" title={name}>
          {name}
        </p>
        <p className="hidden truncate text-xs text-foreground/70 @min-[780px]:block" title={what}>
          {what}
        </p>
      </div>
      <SlotStrip
        slots={slots}
        summary={summary}
        lang={lang}
        className="col-span-3 col-start-1 row-start-3 mt-2.5 @min-[780px]:col-span-1 @min-[780px]:col-start-3 @min-[780px]:row-start-1 @min-[780px]:mt-0"
      />
      <div className="col-start-3 row-span-2 row-start-1 @min-[780px]:col-start-4 @min-[780px]:row-span-1">{chip}</div>
      <p
        className={cn(
          "col-start-2 row-start-2 line-clamp-2 text-xs @min-[780px]:col-start-5 @min-[780px]:row-start-1",
          state === "down" ? "font-semibold text-[var(--ink-red)]" : "text-foreground/70",
        )}
        title={fact}
      >
        {fact}
      </p>
      {next && <PartHelpLine help={next} said={said} />}
    </StripCard>
  );
}
