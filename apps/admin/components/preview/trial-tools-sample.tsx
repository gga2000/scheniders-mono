"use client";

import { useMemo, useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { StaffTextsView } from "@/components/texts/staff-texts-view";
import { TrialToolsView } from "@/components/trials/trial-tools-view";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { TrialNumbers } from "@/lib/trial-numbers";
import type { TrialReminderRow } from "@/lib/trial-reminders";
import { TRIAL_STEPS, type TrialStepKey, type TrialTrack } from "@/lib/trial-tracks";

const DAY = 86_400_000;

/** A shop that signed up `ago` days back, with the steps done on the given days after sign-up. */
function shop(
  n: number,
  name: string,
  ago: number,
  done: Partial<Record<TrialStepKey, number | null>>,
  over: Partial<TrialTrack> = {},
  now = Date.now(),
): TrialTrack {
  const created = now - ago * DAY - 2 * 3_600_000;
  return {
    tenant_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    display_id: 100300 + n,
    name,
    slug: name.toLowerCase().replace(/[^a-z]+/g, "-"),
    created_at: new Date(created).toISOString(),
    trial_ends_at: new Date(created + 7 * DAY).toISOString(),
    owner_phone: "07701234567",
    setup_call_by: null,
    plan_price_iqd: 9000,
    steps: TRIAL_STEPS.map((key) => {
      const day = done[key];
      return { key, done: day !== undefined, at: day === undefined || day === null ? null : new Date(created + day * DAY + 3_600_000).toISOString() };
    }),
    check: { logo: true, products: 8, products_without_photo: 0, delivery_prices: true, store_visitors: 40, store_order: false, link_sent: false },
    orders: 0,
    delivered: 0,
    lock_reason: null,
    exit_reason: null,
    ...over,
  };
}

function sampleTracks(): TrialTrack[] {
  const now = Date.now();
  return [
    shop(1, "Rafidain Perfumes", 5, { first_product: 0, store_look: 0, delivery_prices: null, first_order: 2, courier_link: 3 }, { orders: 14, delivered: 9 }, now),
    shop(2, "Basra Kids", 3, { first_product: 0, store_look: 1 }, {
      check: { logo: true, products: 2, products_without_photo: 1, delivery_prices: false, store_visitors: 3, store_order: false, link_sent: false },
    }, now),
    shop(3, "Kut Shoes", 1, {}, {
      check: { logo: false, products: 0, products_without_photo: 0, delivery_prices: false, store_visitors: 0, store_order: false, link_sent: false },
    }, now),
    shop(4, "Erbil Home", 6, { first_product: 0, store_look: 0, delivery_prices: 0, first_order: 4 }, {
      trial_ends_at: new Date(now + 5 * 3_600_000).toISOString(),
      orders: 3,
    }, now),
    shop(5, "Najaf Gifts", 9, { first_product: 1, store_look: 2 }, {
      lock_reason: "trial_ended",
      trial_ends_at: new Date(now - 2 * DAY).toISOString(),
      check: { logo: true, products: 4, products_without_photo: 2, delivery_prices: true, store_visitors: 6, store_order: false, link_sent: false },
    }, now),
  ];
}

function sampleNumbers(): TrialNumbers {
  const today = new Date();
  const week = (i: number) => new Date(today.getTime() - (7 - i) * 7 * DAY).toISOString().slice(0, 10);
  const starts = [3, 5, 4, 7, 6, 9, 8, 11];
  const paid = [1, 2, 1, 3, 2, 4, 3, 2];
  return {
    month: today.toISOString().slice(0, 7),
    started: 24,
    paid: 7,
    lost: 9,
    lost_no_order: 5,
    running: 8,
    ending_in_3_days: 3,
    weeks: starts.map((s, i) => ({ week_start: week(i), started: s, paid: paid[i] ?? 0 })),
    reasons: { no_orders: 4, price: 2, no_answer: 2, too_hard: 1 },
    needs_reason: [
      {
        tenant_id: "00000000-0000-4000-8000-000000000020",
        display_id: 100288,
        name: "Mosul Phones",
        trial_ended_at: new Date(today.getTime() - 9 * DAY).toISOString(),
        orders: 0,
      },
    ],
  };
}

const REMINDERS: TrialReminderRow[] = [
  { key: "day1_welcome", is_on: false, changed_by_email: null, changed_at: null, sent_30d: 0, opened_30d: 0, last_sent_at: null },
  { key: "day3_next_step", is_on: false, changed_by_email: null, changed_at: null, sent_30d: 0, opened_30d: 0, last_sent_at: null },
  { key: "day6_ends_tomorrow", is_on: false, changed_by_email: null, changed_at: null, sent_30d: 0, opened_30d: 0, last_sent_at: null },
  { key: "day8_locked", is_on: false, changed_by_email: null, changed_at: null, sent_30d: 0, opened_30d: 0, last_sent_at: null },
];

/** Package 2 on the Previews page: the 7-day track with invented shops. Buttons that save are live, so press none. */
export function TrialToolsSample() {
  const [lang, setLang] = useState<ConsoleLang>("ar");
  const now = useMemo(() => new Date(), []);
  const tracks = useMemo(() => sampleTracks(), []);
  const numbers = useMemo(() => sampleNumbers(), []);
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <div className="mb-4 flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <TrialToolsView
          tracks={{ data: tracks }}
          numbers={{ data: numbers }}
          reminders={{ data: REMINDERS }}
          overrides={{}}
          now={now}
          canMarkLeft
          canSwitchReminders
        />
      </div>
    </ConsoleLangProvider>
  );
}

/** The WhatsApp texts page with one text changed. */
export function StaffTextsSample() {
  const [lang, setLang] = useState<ConsoleLang>("ar");
  const now = useMemo(() => new Date(), []);
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <div className="mb-4 flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <StaffTextsView
          rows={[
            {
              key: "trial.on_track",
              body: "{hello} مبروك أول طلب! إذا تحتاج مساعدة بالتوصيل أو المنتجات احنا هنا.",
              updated_by_email: "super.admin@example.com",
              updated_at: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
            },
          ]}
          canEdit
          now={now}
        />
      </div>
    </ConsoleLangProvider>
  );
}
