"use client";

import { useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { StatusView } from "@/components/status/status-view";
import { ConsoleLangProvider, useMerchantsLang, type ConsoleLang } from "@/lib/console-lang";
import type { CheckDetail, Part, PartState } from "@/lib/system-status";
import type { BoardPart, StatusAnswer } from "@/lib/system-status-board";

const MIN = 60_000;
const SLOT = 15 * MIN;

/** 96 slots of one state, with stretches of others: [from slot, to slot, state]. */
function day(base: PartState, ...stretches: Array<[number, number, PartState]>): Array<PartState | null> {
  return Array.from({ length: 96 }, (_, i) => stretches.find(([from, to]) => i >= from && i <= to)?.[2] ?? base);
}

function part(part: Part, state: PartState, fact: string, detail: CheckDetail, slots: Array<PartState | null>, nowMs: number, up: number | null): BoardPart {
  return { part, state, fact, detail, slots, checked_at: new Date(nowMs - 2 * MIN).toISOString(), month_up_pct: up };
}

/**
 * Invented numbers for «System status» on the Previews page: Prime refusing
 * our login for the last 90 minutes, two receipts waiting too long, one slow
 * hour of the hourly jobs in the night, WhatsApp not watched.
 */
export function sampleStatus(nowMs: number, lang: ConsoleLang): StatusAnswer {
  const at = (minutesAgo: number) => new Date(nowMs - minutesAgo * MIN).toISOString();
  const primeFrom = new Date(Math.floor(nowMs / SLOT) * SLOT - 5 * SLOT + 3 * MIN).toISOString();
  return {
    now: new Date(nowMs).toISOString(),
    gates: { paying: 11, shops: 63, couriers: 1, first_paid_at: new Date(nowMs - 75 * 24 * 60 * MIN).toISOString() },
    demo_store: "https://demo.example/",
    orders: {
      last_order_at: at(4),
      last_hour: 38,
      today: 412,
      usual_hour: 34,
      by_hour: [9, 4, 2, 1, 1, 2, 5, 11, 19, 27, 33, 36, 41, 38, 34, 31, 37, 0, 0, 0, 0, 0, 0, 0],
      shops_today: 27,
    },
    board: {
      checked_at: at(2),
      month_up_pct: 99.3,
      parts: [
        part("orders", "ok", "last order 4 min ago", { code: "orders_ok", minutes: 4, lastHour: 38, usualHour: 34 }, day("ok"), nowMs, 100),
        part("store", "ok", "opens in 1.2 s", { code: "store_ok", ms: 1240 }, day("ok", [30, 31, "warn"]), nowMs, 99.9),
        part("prime", "down", "Prime refuses our login", { code: "prime_login_refused", links: 4 }, day("ok", [90, 95, "down"]), nowMs, 97.1),
        part("hourly_jobs", "ok", "every job ran", { code: "jobs_ok" }, day("ok", [20, 20, "warn"]), nowMs, 100),
        part("admin_lists", "ok", "slowest 0.6 s", { code: "lists_ok", total: 9, slowestMs: 640 }, day("ok"), nowMs, 99.8),
        part("receipts", "warn", "longest 2 h 25 min", { code: "receipts_long", waiting: 2, oldestMinutes: 145 }, day("ok", [94, 95, "warn"]), nowMs, 100),
        part("phone_alerts", "ok", "last sent 10:41", { code: "phone_ok", lastSentAt: at(1), sentHour: 41 }, day("ok"), nowMs, 100),
        part("whatsapp", "off", "silent, no alerts", { code: "off" }, day("off"), nowMs, null),
      ],
      incidents: [
        { part: "prime", started_at: primeFrom, ended_at: null, fact: "Prime refuses our login", detail: { code: "prime_login_refused", links: 4 } },
        { part: "admin_lists", started_at: "2026-12-14T19:53:00Z", ended_at: "2026-12-14T22:33:00Z", fact: "could not load: Subscriptions", detail: { code: "lists_failed", total: 9, failed: ["Subscriptions"] } },
        { part: "prime", started_at: "2026-11-22T08:10:00Z", ended_at: "2026-11-26T09:30:00Z", fact: "Prime refuses our login", detail: { code: "prime_login_refused", links: 4 } },
      ],
      off: [{ part: "whatsapp", off_since: "2026-12-14T09:00:00Z", note: lang === "ar" ? "وكفه Ali عن قصد" : "Ali stopped it on purpose" }],
    },
  };
}

/** The status page as Ali will see it, Arabic first, with its own عربي / EN switch and working buttons that change nothing real. */
export function StatusSample() {
  const [lang, setLang] = useMerchantsLang();
  const [nowMs] = useState(() => Date.now());
  const [result, setResult] = useState<boolean | null>(null);
  return (
    <ConsoleLangProvider lang={lang}>
      <StatusView
        answer={sampleStatus(nowMs, lang)}
        nowMs={nowMs}
        langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />}
        admin={{
          switchPart: { onSwitch: () => undefined, switching: false },
          testAlert: { onSend: () => setResult(true), sending: false, result },
          pageOpens: {
            failed: false,
            summary: {
              countingSince: "2026-12-01",
              ruleReady: true,
              pages: [
                { page: "/merchants", label: "Merchants", opens: 214, people: ["Ali", "Noor"] },
                { page: "/support", label: "Support", opens: 131, people: ["Noor", "Karrar"] },
                { page: "/payments", label: "Payments to check", opens: 76, people: ["Ali"] },
                { page: "/merchants/[id]", label: "One shop's page", opens: 58, people: ["Ali"] },
                { page: "/leads", label: "Leads", opens: 33, people: ["Mohammed"] },
                { page: "/status", label: "System status", opens: 21, people: ["Ali"] },
              ],
              few: [
                { page: "/usage", label: "Orders by hour", opens: 2, people: ["Ali"] },
                { page: "/whatsapp", label: "WhatsApp costs", opens: 0, people: [] },
              ],
            },
          },
        }}
      />
    </ConsoleLangProvider>
  );
}
