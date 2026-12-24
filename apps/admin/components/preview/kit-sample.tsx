"use client";

import { Activity, Inbox, ShoppingBag, Store, Truck, type LucideIcon } from "lucide-react";
import {
  CountUp,
  EmptyState,
  HeroCell,
  HeroStrip,
  HourBars,
  IconTile,
  LiveDot,
  MeterRow,
  Panel,
  SlotStrip,
  StripCard,
  ToneChip,
  type Slot,
  type Tone,
} from "@/components/shared/kit";
import { ROW_GRID } from "@/components/status/part-row";
import { formatCount } from "@/lib/format";

const HOURS = [3, 2, 1, 1, 1, 2, 4, 7, 10, 14, 18, 22, 25, 24, 21, 19, 22, 27, 31, 34, 30, 22, 12, 6];

const day = (stopped: boolean): Slot[] => Array.from({ length: 96 }, (_, i) => ({
  state: stopped && i >= 88 ? "down" : i === 41 ? "warn" : "ok",
  label: `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`,
}));

/**
 * Every part of the screen kit once, with invented numbers: what the other
 * packages build from. Opens on the Previews page.
 */
export function KitSample() {
  return (
    <div className="space-y-5">
      <HeroStrip label="Sample numbers">
        <HeroCell label="Right now" wide note="Prime link refuses our login since 09:12" noteTone="bad">
          <p className="mt-1 flex items-center gap-2.5 text-[28px] font-semibold leading-tight">
            <LiveDot tone="red" /> 1 part needs you
          </p>
        </HeroCell>
        <HeroCell label="Orders, last hour" value={<CountUp value={38} format={formatCount} />} note="normal for this hour" noteTone="good" />
        <HeroCell label="Orders by hour, today" note="midnight to now">
          <div className="mt-2 w-48">
            <HourBars values={HOURS} currentHour={19} onDark height={44} summary="Orders by hour today, busiest at 7 PM" />
          </div>
        </HeroCell>
      </HeroStrip>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <SamplePart icon={ShoppingBag} tone="green" name="Orders coming in" what="Stores take orders and they reach the shops" slots="Last 24 hours: one short stop at 10:15" state="Running" fact="last order 2 min ago" />
          <SamplePart icon={Truck} tone="red" name="Prime courier link" what="We send parcels to Prime" slots="Last 24 hours: not working for the last 2 hours" state="Login refused" fact="for 2 h" />
        </div>
        <Panel title="Busiest shops today" aside={<Activity className="h-4 w-4 text-foreground/50" aria-hidden="true" />}>
          <MeterRow label="عطور الرافدين" value={96} max={96} />
          <MeterRow label="ساعات دجلة" value={71} max={96} />
          <MeterRow label="موبايلات الكرادة" value={58} max={96} />
        </Panel>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="Empty list">
          <EmptyState icon={Inbox} title="No receipts waiting">
            Receipts that shops send to add money show here until someone checks them.
          </EmptyState>
        </Panel>
        <Panel title="Chips and tiles">
          <div className="flex flex-wrap items-center gap-2">
            <ToneChip tone="green">Running</ToneChip>
            <ToneChip tone="amber">2 waiting</ToneChip>
            <ToneChip tone="red">Login refused</ToneChip>
            <ToneChip tone="grey">Off on purpose</ToneChip>
            <ToneChip tone="violet" icon={Truck}>
              With courier
            </ToneChip>
            <IconTile icon={Store} tone="blue" size="sm" />
          </div>
        </Panel>
      </div>
    </div>
  );
}

/** A row as System status draws it (part-row.tsx), with its grid. */
function SamplePart({ icon, tone, name, what, slots, state, fact }: { icon: LucideIcon; tone: Tone; name: string; what: string; slots: string; state: string; fact: string }) {
  return (
    <StripCard tone={tone} innerClassName={ROW_GRID}>
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold text-foreground" title={name}>
          {name}
        </p>
        <p className="truncate text-xs text-foreground/70" title={what}>
          {what}
        </p>
      </div>
      <SlotStrip slots={day(tone === "red")} summary={slots} className="order-last col-span-3 @min-[780px]:order-none @min-[780px]:col-span-1" />
      <div className="flex flex-col items-end gap-1 @min-[780px]:contents">
        <div className="@min-[780px]:justify-self-start">
          <ToneChip tone={tone}>{state}</ToneChip>
        </div>
        <p className="text-right text-xs text-foreground/70 @min-[780px]:text-left">{fact}</p>
      </div>
    </StripCard>
  );
}
