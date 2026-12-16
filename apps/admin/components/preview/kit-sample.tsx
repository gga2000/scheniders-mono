"use client";

import { Activity, Inbox, ShoppingBag, Store, Truck } from "lucide-react";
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
} from "@/components/shared/kit";
import { formatCount } from "@/lib/format";

const HOURS = [3, 2, 1, 1, 1, 2, 4, 7, 10, 14, 18, 22, 25, 24, 21, 19, 22, 27, 31, 34, 30, 22, 12, 6];

const DAY: Slot[] = Array.from({ length: 96 }, (_, i) => ({
  state: i >= 88 ? "down" : i === 41 ? "warn" : "ok",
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

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          <StripCard tone="green">
            <IconTile icon={ShoppingBag} tone="green" />
            <div className="w-52 min-w-0">
              <p className="font-semibold text-foreground">Orders coming in</p>
              <p className="text-xs text-foreground/70">Stores take orders and they reach the shops</p>
            </div>
            <SlotStrip slots={DAY} summary="Last 24 hours: one short stop at 10:15" className="flex-1" />
            <ToneChip tone="green">Running</ToneChip>
          </StripCard>
          <StripCard tone="red">
            <IconTile icon={Truck} tone="red" />
            <div className="w-52 min-w-0">
              <p className="font-semibold text-foreground">Prime courier link</p>
              <p className="text-xs text-foreground/70">We send parcels to Prime</p>
            </div>
            <SlotStrip slots={DAY} summary="Last 24 hours: not working since 22:00" className="flex-1" />
            <ToneChip tone="red">Login refused</ToneChip>
          </StripCard>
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
