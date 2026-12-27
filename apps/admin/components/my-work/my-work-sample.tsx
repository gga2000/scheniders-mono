"use client";

import { useState } from "react";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import type { GoalAnswer } from "@/lib/grow";
import type { MyWork } from "@/lib/my-work";
import type { StaffRepeat } from "@/lib/staff-repeats";
import { MyWorkView } from "./my-work-view";
import { GiveTaskDialog } from "./give-task-dialog";
import { RepeatsPanel } from "./repeats-panel";

/*
 * An invented Wednesday for the Previews page (build plan base): Noor's day
 * at 11 AM Baghdad with one late call, two chats, three shops in trouble and
 * two receipts, two tasks from Ali (one late) and one ticked off. No real shop, phone or person.
 */

const NOW = "2026-12-16T08:00:00.000Z";
const at = (minutesAgo: number) => new Date(Date.parse(NOW) - minutesAgo * 60_000).toISOString();
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const NOOR = uid(1);

export const SAMPLE_WORK: MyWork = {
  now: NOW,
  day_start: "2026-12-15T21:00:00.000Z",
  person: { id: NOOR, name: "Noor", role: "support_staff" },
  calls: {
    count: 3,
    late: 1,
    unowned: 2,
    items: [
      {
        id: uid(11), kind: "trial_end", topic: null, due_at: at(65), attempts: 1, late: true, phone: "07700000001",
        requested_by: null, tenant_id: uid(101), business_name: "Lamsa Perfumes", display_id: 100231,
        trial_ends_at: at(-1440), shop_status: "trial",
        last_call: { outcome: "no_answer", admin_name: "Noor", created_at: at(1500) },
      },
      {
        id: uid(12), kind: "welcome_call", topic: null, due_at: at(-90), attempts: 0, late: false, phone: "07700000002",
        requested_by: null, tenant_id: uid(102), business_name: "Dar Al Kutub", display_id: 100244,
        trial_ends_at: at(-8000), shop_status: "trial", last_call: null,
      },
      {
        id: uid(13), kind: "staff_call_back", topic: "renewal_no_orders", due_at: at(-240), attempts: 0, late: false, phone: "07700000003",
        requested_by: "Ali", tenant_id: uid(103), business_name: "Basra Kids", display_id: 100198,
        trial_ends_at: null, shop_status: "active", last_call: null,
      },
    ],
  },
  chats: {
    count: 2,
    items: [
      { id: uid(21), tenant_id: uid(104), business_name: "Noor Al Huda Store", display_id: 100120, waiting_since: at(42), preview: "The order page does not open on my phone", owner_name: "Noor", free: false },
      { id: uid(22), tenant_id: uid(105), business_name: "Karbala Home", display_id: 100207, waiting_since: at(12), preview: "How do I add a second phone number?", owner_name: null, free: true },
    ],
  },
  shops: {
    count: 3,
    items: [
      { tenant_id: uid(106), business_name: "Zain Watches", display_id: 100162, problems: [{ code: "billing_locked", since: at(2000), detail: null }], open_case: null, last_contact_at: at(4000) },
      { tenant_id: uid(107), business_name: "Erbil Shoes", display_id: 100177, problems: [{ code: "prime_error", since: at(300), detail: "401 from Prime" }, { code: "wallet_empty", since: at(200), detail: null }], open_case: { id: uid(201), status: "waiting_us" }, last_contact_at: null },
      { tenant_id: uid(108), business_name: "Mosul Sweets", display_id: 100189, problems: [{ code: "trial_ending", since: null, detail: null }], open_case: null, last_contact_at: at(1500) },
    ],
  },
  receipts: {
    count: 2,
    mine: 1,
    again: 1,
    items: [
      { id: uid(31), tenant_id: uid(109), business_name: "Najaf Gifts", display_id: 100211, amount_iqd: 25000, method: "qi_card", created_at: at(25), mine: true, second_look: false },
      { id: uid(32), tenant_id: uid(114), business_name: "Samarra Fabrics", display_id: 100226, amount_iqd: 9000, method: "zain_cash", created_at: at(70), mine: false, second_look: true },
    ],
  },
  done: {
    count: 5,
    items: [
      { action: "support_reply", tenant_id: uid(110), business_name: "Kufa Fashion", display_id: 100150, details: null, at: at(20) },
      { action: "support_task_logged", tenant_id: uid(111), business_name: "Hilla Phones", display_id: 100171, details: { outcome: "done" }, at: at(55) },
      { action: "approve_topup_request", tenant_id: uid(112), business_name: "Duhok Books", display_id: 100133, details: { amount_iqd: 9000 }, at: at(80) },
      { action: "staff_task_done", tenant_id: null, business_name: null, display_id: null, details: { task_id: uid(303), title: "Answer the chats from last night" }, at: at(90) },
      { action: "add_note", tenant_id: uid(113), business_name: "Amara Store", display_id: 100140, details: null, at: at(130) },
    ],
  },
  team: [
    { id: NOOR, name: "Noor", role: "support_staff", calls: 3, chats: 1, shops: 3, receipts: 1, done: 5 },
    { id: uid(2), name: "Karrar", role: "support_staff", calls: 1, chats: 0, shops: 2, receipts: 3, done: 9 },
    { id: uid(3), name: "Mohammed", role: "support_staff", calls: 4, chats: 1, shops: 1, receipts: 0, done: 2 },
  ],
  tasks: {
    open: [
      {
        id: uid(301), title: "Call Lamsa Perfumes about renewing", note: "They asked twice about the Team plan",
        from_id: uid(9), from_name: "Ali", tenant_id: uid(101), business_name: "Lamsa Perfumes", display_id: 100231,
        due_at: at(30), created_at: at(180), done_at: null, late: true,
      },
      {
        id: uid(302), title: "Check the new shops' first products", note: null,
        from_id: uid(9), from_name: "Ali", tenant_id: null, business_name: null, display_id: null,
        due_at: at(-240), created_at: at(60), done_at: null, late: false,
      },
    ],
    done: [
      {
        id: uid(303), title: "Answer the chats from last night", note: null,
        from_id: uid(9), from_name: "Ali", tenant_id: null, business_name: null, display_id: null,
        due_at: null, created_at: at(300), done_at: at(90), late: false,
      },
    ],
    team: { [NOOR]: 2, [uid(2)]: 1, [uid(3)]: 0 },
  },
  alerts_on: [NOOR, uid(3)],
};

/** An invented goal: 11 of 20 paying shops by 1 Feb 2027. */
export const SAMPLE_GOAL: GoalAnswer = { goal: { target: 20, by: "2027-02-01", hidden: false }, paying_now: 11, paying_4w_ago: 7 };

const SAMPLE_REPEATS: StaffRepeat[] = [
  { id: uid(401), title: "Check yesterday's receipts", note: null, every: "day", weekday: null, monthday: null, at: "10:00", to_id: NOOR, to_name: "Noor", to_active: true, last_done_at: at(1380) },
  { id: uid(402), title: "Look at the new stores", note: null, every: "week", weekday: 0, monthday: null, at: "11:00", to_id: uid(2), to_name: "Karrar", to_active: true, last_done_at: null },
];

export function MyWorkSample() {
  const [lang, setLang] = useMerchantsLang();
  const [giveTo, setGiveTo] = useState<string | null>(null);
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-4">
        <div className="flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <MyWorkView
          work={SAMPLE_WORK}
          now={new Date(NOW)}
          own
          personId={NOOR}
          goal={SAMPLE_GOAL}
          onGiveTask={setGiveTo}
          repeats={<RepeatsPanel repeats={SAMPLE_REPEATS} now={new Date(NOW)} stoppingId={null} onStop={() => undefined} />}
        />
        <GiveTaskDialog personId={giveTo} people={SAMPLE_WORK.team.map((m) => ({ id: m.id, name: m.name }))} onClose={() => setGiveTo(null)} />
      </div>
    </ConsoleLangProvider>
  );
}
