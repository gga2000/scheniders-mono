"use client";

import { useState } from "react";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { WindowFacts } from "@/lib/shop-window-facts";
import { ShopWindowFacts } from "@/components/merchants/shop-window/shop-window-facts";
import { TakeBackStrip } from "@/components/merchants/shop-window/take-back";
import { LogCallForm } from "@/components/merchants/shop-window/log-call-form";
import { OwnerCard } from "@/components/merchants/shop-window/shop-window-rail";
import { cn } from "@/lib/utils";

/*
 * Package 3 on the Previews page: the shop window's new parts with an
 * invented shop (#100184, عطور الرافدين). Nothing here reads or writes a real
 * shop; the buttons that would write are shown, and pressing them in the
 * preview fails like any write to a shop that does not exist.
 */

const NOW = new Date("2026-12-16T12:00:00Z");
const SHOP = "00000000-0000-4000-8000-000000100184";
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();

const TAKE_BACK_TX = "00000000-0000-4000-8000-0000000000f1";

const NEEDS_ACTION: WindowFacts = {
  wallet: {
    balance_iqd: 11_250,
    fees_14d_iqd: 17_500,
    fee_days: 12,
    first_fee_at: "2026-11-20T09:00:00Z",
    daily_iqd: 1_250,
    state: "ok",
    days_left: 9,
    by_day: [1800, 1650, 1500, 1500, 1400, 1300, 1250, 1100, 1250, 1000, 900, 950, 800, 700],
  },
  owner: {
    user_id: "00000000-0000-4000-8000-0000000000a1",
    email: "rafidain.perfume@gmail.com",
    last_seen_at: minutesAgo(2 * 24 * 60),
    active_days: [true, true, false, true, true, false, true],
    other_shops: [{ id: "00000000-0000-4000-8000-000000100190", code: "100190", name: "رافدين ستور 2" }],
  },
  receipt: { waiting: 1, id: "00000000-0000-4000-8000-0000000000b1", amount_iqd: 25_000, sent_at: minutesAgo(40) },
  chat: {
    open: 1,
    id: "00000000-0000-4000-8000-0000000000c1",
    waiting_since: minutesAgo(12),
    last_from: "merchant",
    preview: "شلون أطبع اللاصقات؟",
  },
  call_back: { task_id: "00000000-0000-4000-8000-0000000000d1", due_at: "2026-12-17T07:00:00Z" },
  renewal_call: { due_at: "2026-12-16T15:00:00Z", topic: "renewal_price" },
  my_recent_call: { id: "00000000-0000-4000-8000-0000000000e1", outcome: "no_answer", note: "", created_at: minutesAgo(3), call_back_at: null },
  take_back: { tx_id: TAKE_BACK_TX, amount_iqd: 25_000, at: minutesAgo(4), by: "Ali" },
};

const ALL_WELL: WindowFacts = {
  ...NEEDS_ACTION,
  wallet: { ...NEEDS_ACTION.wallet, balance_iqd: 48_000, days_left: 38 },
  owner: { ...NEEDS_ACTION.owner, last_seen_at: minutesAgo(25), active_days: [true, true, true, true, true, true, true], other_shops: [] },
  receipt: null,
  chat: null,
  call_back: null,
  renewal_call: null,
};

const NEW_SHOP: WindowFacts = {
  ...ALL_WELL,
  wallet: { ...ALL_WELL.wallet, balance_iqd: 0, fees_14d_iqd: 0, fee_days: 0, first_fee_at: null, daily_iqd: null, state: "too_early", days_left: null },
  owner: { ...ALL_WELL.owner, last_seen_at: null, active_days: [false, false, false, false, false, false, false] },
};

const TENANT = { contact_email: "rafidain.perfume@gmail.com", contact_phone: "07701234567" };

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[13px] font-semibold text-foreground/70">{title}</h3>
      {children}
    </section>
  );
}

export function Package3Sample() {
  const [lang, setLang] = useState<ConsoleLang>("ar");
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-6 bg-[#F7F4EF] p-4 dark:bg-[#131211]">
        <div className="flex gap-1 rounded-[12px] bg-foreground/[0.05] p-1 w-fit">
          {(["ar", "en"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setLang(value)}
              aria-pressed={lang === value}
              className={cn("rounded-[9px] px-3 py-1 text-[13px] font-semibold", lang === value ? "bg-[var(--card-bg)] shadow-sm" : "text-foreground/70")}
            >
              {value === "ar" ? "عربي" : "EN"}
            </button>
          ))}
        </div>
        <Block title="Four facts: a shop that needs us">
          <ShopWindowFacts read={{ state: "ready", facts: NEEDS_ACTION }} now={NOW} />
        </Block>
        <Block title="Four facts: all well (grey)">
          <ShopWindowFacts read={{ state: "ready", facts: ALL_WELL }} now={NOW} />
        </Block>
        <Block title="Four facts: a new shop, too early to tell">
          <ShopWindowFacts read={{ state: "ready", facts: NEW_SHOP }} now={NOW} />
        </Block>
        <Block title="Four facts: loading, and a failed read">
          <div className="space-y-3">
            <ShopWindowFacts read={{ state: "loading" }} now={NOW} />
            <ShopWindowFacts read={{ state: "failed", onRetry: () => undefined, retrying: false }} now={NOW} />
          </div>
        </Block>
        <div className="grid gap-5 md:grid-cols-2">
          <Block title="Take back money added by mistake (Ali)">
            <TakeBackStrip shopId={SHOP} now={NOW} canTakeBack line={{ txId: TAKE_BACK_TX, amount: 25_000, at: minutesAgo(4), by: "Ali" }} />
            <TakeBackStrip shopId={SHOP} now={NOW} canTakeBack={false} line={{ txId: TAKE_BACK_TX, amount: 25_000, at: minutesAgo(27), by: "Ali" }} />
          </Block>
          <Block title="Owner card with login steps (Ali)">
            <OwnerCard
              tenant={TENANT}
              desk={null}
              facts={NEEDS_ACTION}
              steps={{ canSendLink: true, canChangeLogin: true, open: null, waiting: false, onOpen: () => undefined }}
              now={NOW}
            />
          </Block>
          <Block title="Log a call">
            <div className="rounded-[18px] border border-[var(--card-border)] bg-[var(--card-bg)] px-[18px] py-4">
              <LogCallForm
                shopId={SHOP}
                shopName="عطور الرافدين"
                recent={NEEDS_ACTION.my_recent_call}
                promised={NEEDS_ACTION.call_back?.due_at ?? null}
                renewalTopic={NEEDS_ACTION.renewal_call?.topic ?? null}
                now={NOW}
                onDone={() => undefined}
              />
            </div>
          </Block>
        </div>
      </div>
    </ConsoleLangProvider>
  );
}
