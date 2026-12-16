"use client";

import { useMemo, useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { GrowView, type GrowActions } from "@/components/grow/grow-view";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import type { GrowBoard, GrowShop } from "@/lib/grow";

const DAY = 86_400_000;

const NAMES = [
  "Layla Perfumes", "Dijla Gifts", "Noor Abayas", "Babil Phones", "Karbala Sweets", "Sama Kids", "Basra Watches", "Zahra Beauty",
  "Rafidain Books", "Anbar Shoes", "Najaf Dates", "Erbil Outdoor", "Mosul Linen", "Kut Home", "Hilla Spices", "Diyala Toys",
  "Amara Bags", "Samawa Tea", "Ramadi Tools", "Duhok Honey",
];

/**
 * Invented numbers for «Grow» on the Previews page: 20 open shops (12
 * paying, 8 on trial, 3 of them ending soon), a goal of 50 by the first of
 * the month after next, words written and already on Ali's phone, two
 * messages sent before, and doors with ads ahead.
 */
export function sampleGrowBoard(nowMs: number): GrowBoard {
  const at = (days: number) => new Date(nowMs + days * DAY).toISOString();
  const shops: GrowShop[] = NAMES.map((name, i) => {
    const trial = i >= 12;
    return {
      tenant_id: `s${i}`,
      display_id: 100200 + i,
      name,
      status: trial ? "trial" : "active",
      plan: i % 5 === 0 ? "professional" : i % 2 === 0 ? "starter" : "growth",
      trial_ends_at: trial ? at(i - 11) : null,
      created_at: at(-60 + i * 3),
      paying: !trial,
      has_owner: i !== 19,
      orders: trial && i % 3 === 0 ? 0 : 40 - i,
      published: !(trial && i % 4 === 0),
    };
  });
  const today = dayOf(nowMs);
  const [y, m] = today.split("-").map(Number);
  const by = `${m + 2 > 12 ? y + 1 : y}-${String(m + 2 > 12 ? m - 10 : m + 2).padStart(2, "0")}-01`;
  return {
    read_at: at(0),
    next_send_at: at(0),
    paying_now: 12,
    paying_4w_ago: 7,
    goal: { target: 50, by: by > addDays(today, 20) ? by : addDays(today, 47), hidden: false },
    shops,
    doors: [
      { door: "ad", shops: 9, paid: 5, orders: 410, details: [{ detail: "facebook", shops: 6 }, { detail: "tiktok", shops: 3 }] },
      { door: "unknown", shops: 6, paid: 4, orders: 380, details: [] },
      { door: "direct", shops: 3, paid: 1, orders: 70, details: [] },
      { door: "staff", shops: 2, paid: 2, orders: 150, details: [] },
      { door: "link", shops: 1, paid: 0, orders: 4, details: [{ detail: "ali", shops: 1 }] },
    ],
    messages: [
      { id: 2, body: "صار عدكم تجربة الأسعار: جرب سعرين لنفس العطر وشوف ياهو يجيب ربح أكثر.", group_label: "يدفعون", shops: 12, tested_at: at(-3), sent_at: at(-3), by: "Ali", reached: 12, opened: 9 },
      { id: 1, body: "تجربتك تخلص قريب. إذا تحتاج مساعدة بأول طلب، دز لنا.", group_label: "تجربتهم تخلص خلال 3 أيام", shops: 3, tested_at: at(-9), sent_at: at(-9), by: "Ali", reached: 3, opened: 1 },
    ],
  };
}

export function GrowSample() {
  const [lang, setLang] = useMerchantsLang();
  const [nowMs] = useState(() => Date.now());
  const board = useMemo(() => sampleGrowBoard(nowMs), [nowMs]);
  const actions = useMemo<GrowActions>(
    () => ({
      saveGoal: async () => null,
      test: async (input) => ({ success: true, id: 3, shops: input.tenant_ids.length, owners: input.tenant_ids.length, test_shop: { tenant_id: "own", name: "Ali Perfumes" } }),
      send: async () => ({ success: true, id: 3, reached: 5, skipped: 0, sent_at: new Date(nowMs).toISOString() }),
    }),
    [nowMs],
  );
  const body = "تجربتك تخلص خلال 3 أيام. إذا بعدك ما سويت أول طلب، دز لنا ونسويه وياك بخمس دقايق.";

  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <GrowView
          board={board}
          nowMs={nowMs}
          actions={actions}
          langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />}
          start={{ group: "trial_ending", body }}
        />
      </div>
    </ConsoleLangProvider>
  );
}
