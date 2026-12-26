import { describe, expect, it } from "vitest";
import type { CheckDetail } from "./system-status";
import { partHelp, type HelpFor } from "./system-status-help";

const at = "2026-12-25T09:00:00Z";
const busy = { lastHour: 0, usualHour: 4 };

/** Everything a check can find that turns a part red (lib/system-status.ts, the rules). */
const RED: CheckDetail[] = [
  { code: "orders_stopped", minutes: 52, ...busy },
  { code: "store_failed", status: 500 },
  { code: "store_no_checkout", error: "P0001 boom" },
  { code: "prime_login_refused", links: 4 },
  { code: "prime_stale", minutes: 45, links: 4 },
  { code: "jobs_failed", problems: 1, first: "The pause lift", job: "lift-ended-pauses" },
  { code: "lists_failed", total: 11, failed: ["Trials", "All orders"] },
  { code: "phone_failing", failedHour: 6 },
  { code: "whatsapp_refused", since: at },
];
/** And amber. */
const AMBER: CheckDetail[] = [
  { code: "orders_quiet", at, minutes: 3000, ...busy },
  { code: "orders_none", ...busy },
  { code: "store_slow", ms: 3100 },
  { code: "prime_errors", withError: 1, stuck: 2, links: 4 },
  { code: "lists_slow", total: 11, slowestMs: 3400, slowest: "Trials" },
  { code: "receipts_long", waiting: 2, oldestMinutes: 145 },
  { code: "phone_some_failed", sentHour: 9, failedHour: 1 },
];
const RUNNING: CheckDetail[] = [
  { code: "orders_ok", minutes: 4, ...busy },
  { code: "store_ok", ms: 900 },
  { code: "prime_ok", syncedAt: at, links: 4 },
  { code: "jobs_ok" },
  { code: "lists_ok", total: 11, slowestMs: 600 },
  { code: "receipts_none" },
  { code: "receipts_waiting", waiting: 1, oldestMinutes: 4 },
  { code: "phone_ok", lastSentAt: at, sentHour: 2 },
  { code: "whatsapp_ok" },
  { code: "off" },
];

const boss: HelpFor = { lang: "en", superAdmin: true, demoStore: "https://demo.usefermi.com/" };
const staff: HelpFor = { ...boss, superAdmin: false };

describe("what a red or amber part means, and what to do", () => {
  it("has both lines for a super admin, in both languages, for everything a check can find", () => {
    for (const detail of [...RED, ...AMBER]) {
      const en = partHelp(detail, boss);
      const ar = partHelp(detail, { ...boss, lang: "ar" });
      expect(en?.means, detail.code).toBeTruthy();
      expect(en?.todo.length, detail.code).toBeGreaterThan(0);
      expect(ar?.means, detail.code).toMatch(/^[«؀-ۿ]/);
      expect(ar?.todo.length, detail.code).toBe(en?.todo.length);
      for (const step of ar?.todo ?? []) expect(step.say, detail.code).toMatch(/^[«؀-ۿ]/);
    }
  });

  it("says nothing under a part that runs or is not watched", () => {
    for (const detail of RUNNING) expect(partHelp(detail, boss), detail.code).toBeNull();
  });

  it("never sends staff to a tool only a super admin has", () => {
    for (const detail of [...RED, ...AMBER]) {
      const help = partHelp(detail, staff);
      expect(help?.means, detail.code).toBeTruthy();
      expect(help?.todo.map((step) => step.say).join(" "), detail.code).not.toMatch(/Vercel|Supabase|code/);
    }
    // On a red part they get the words for a merchant who asks.
    expect(partHelp(RED[0], staff)?.todo.map((step) => step.say).join(" ")).toContain("say we are working on it");
  });

  it("opens the place a step is done, from that step", () => {
    const links = (detail: CheckDetail, who = boss) => partHelp(detail, who)?.todo.map((step) => step.link);
    expect(links({ code: "store_failed", status: null })).toMatchObject([{ href: "https://demo.usefermi.com/", newTab: true }]);
    expect(links({ code: "store_failed", status: null }, { ...boss, demoStore: null })).toEqual([undefined]);
    expect(links({ code: "lists_failed", total: 11, failed: ["No such list", "Trials"] })).toMatchObject([{ href: "/trials", newTab: false }]);
    // A refused login is fixed with new keys: Vercel's own page of keys belongs to the second step, and staff have no such button.
    expect(links({ code: "prime_login_refused", links: 4 })).toMatchObject([undefined, { label: "Open Vercel", newTab: true }, undefined]);
    expect(links({ code: "prime_login_refused", links: 4 }, staff)).toEqual([undefined]);
    // Any staff member checks receipts.
    expect(links({ code: "receipts_long", waiting: 2, oldestMinutes: 145 }, staff)).toMatchObject([{ href: "/payments" }]);
  });

  it("names the broken lists in the page's language", () => {
    expect(partHelp({ code: "lists_failed", total: 11, failed: ["Trials", "All orders"] }, { ...staff, lang: "ar" })?.means).toBe("الفريق يشوف خطأ بدل التجارب، كل الطلبات.");
  });
});
