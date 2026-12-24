"use client";

import {
  BellRing,
  Clock,
  ListChecks,
  MessageCircle,
  ShoppingCart,
  Store,
  Truck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { IconTile, SlotStrip, StripCard, ToneChip, type Tone } from "@/components/shared/kit";
import { useConsoleLang } from "@/lib/console-lang";
import { factLine, PART_WORDS, STATE_TONE, stateWord, type Part, type PartState } from "@/lib/system-status";
import { readDetail, slotState, type BoardPart } from "@/lib/system-status-board";

export const PART_ICON: Record<Part, LucideIcon> = {
  orders: ShoppingCart,
  store: Store,
  prime: Truck,
  hourly_jobs: Clock,
  admin_lists: ListChecks,
  receipts: Wallet,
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
 * up with it. On a wide card one line (icon, name, 24 hours, state, fact); on
 * a narrow one the strip drops under the name.
 */
export const ROW_GRID =
  "grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 @min-[780px]:grid-cols-[40px_minmax(160px,250px)_minmax(0,1fr)_136px_minmax(120px,160px)]";

/** A part's row on the page, for the band's links to it. */
export function partRowId(part: Part): string {
  return `part-${part}`;
}

/** One part of Fermi: what it is, its last 24 hours, its state now and the one fact behind it. */
export function PartRow({ part, row, labels, nowMs }: { part: Part; row: BoardPart | null; labels: string[]; nowMs: number }) {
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
  // A row stored before its detail changed shape still says what it saw, in English.
  const fact = row === null ? (ar ? "أول فحص خلال 5 دقايق" : "first check within 5 min") : detail ? factLine(detail, lang, nowMs) : row.fact;

  const slots = (row?.slots ?? Array.from({ length: 96 }, () => null)).map((s, i) => ({ state: slotState(s), label: labels[i] ?? "" }));
  const downSlots = slots.filter((s) => s.state === "down").length;
  const summary = ar
    ? `${name}، آخر 24 ساعة: ${downSlots === 0 ? "ما وكف" : `واكف ${downSlots * 15} دقيقة`}`
    : `${name}, last 24 hours: ${downSlots === 0 ? "never down" : `down for ${downSlots * 15} min`}`;

  return (
    <StripCard tone={tone} as="li" innerClassName={ROW_GRID}>
      <IconTile icon={PART_ICON[part]} tone={state === "off" ? "grey" : tone} />
      <div id={partRowId(part)} className="min-w-0 scroll-mt-24">
        <p className="truncate text-[15px] font-semibold text-foreground" title={name}>
          {name}
        </p>
        <p className="truncate text-xs text-foreground/70" title={what}>
          {what}
        </p>
      </div>
      <SlotStrip
        slots={slots}
        summary={summary}
        className="order-last col-span-3 @min-[780px]:order-none @min-[780px]:col-span-1"
      />
      <div className="flex flex-col items-end gap-1 @min-[780px]:contents">
        <div className="@min-[780px]:justify-self-start">{chip}</div>
        <p
          className={
            state === "down"
              ? "truncate text-right text-xs font-semibold text-[var(--ink-red)] @min-[780px]:text-left"
              : "truncate text-right text-xs text-foreground/70 @min-[780px]:text-left"
          }
          title={fact}
        >
          {fact}
        </p>
      </div>
    </StripCard>
  );
}
