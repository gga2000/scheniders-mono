import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminClient } from "@/lib/admin-supabase";
import { supabaseStub } from "@/lib/supabase-stub.test-data";
import { factLine, LIST_PAGES } from "@/lib/system-status";

/*
 * 24 Dec 2026: the 7-day track answered fine but held a step with no yes or
 * no, so the Trials page refused the whole list while System status said the
 * admin lists were green. A list the page cannot read now counts as down.
 */

let stub: ReturnType<typeof supabaseStub>;
vi.mock("@/lib/admin-supabase", () => ({ createAdminClient: () => stub.client }));

const { CHECKED_LISTS, checkAdminLists, checkoutFault } = await import("./system-checks");

const TRACK = {
  tenant_id: "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f",
  display_id: 100175,
  name: "Shop",
  slug: "shop",
  created_at: "2026-12-22T09:00:00Z",
  trial_ends_at: "2026-12-29T09:00:00Z",
  owner_phone: null,
  setup_call_by: null,
  plan_price_iqd: 9000,
  steps: [{ key: "delivery_prices", done: false, at: null }],
  check: { logo: false, products: 0, products_without_photo: 0, delivery_prices: false, store_visitors: 0, store_order: false, link_sent: false },
  orders: 0,
  delivered: 0,
  lock_reason: null,
  exit_reason: null,
};

beforeEach(() => {
  stub = supabaseStub();
  for (const fn of [
    "admin_subscription_desk", "admin_topup_queue", "admin_locked_shops", "support_shops_needing_us", "support_tasks_due",
    "admin_shops_needing_money", "admin_trial_pipeline", "admin_weekly_dashboard", "admin_paying_merchants", "admin_all_orders",
  ]) {
    stub.state.functions[fn] = () => ({ data: [], error: null });
  }
  stub.state.functions.admin_trial_tracks = () => ({ data: [TRACK], error: null });
});

describe("the admin lists check", () => {
  it("is fine while every list answers in words its page can read", async () => {
    expect(CHECKED_LISTS).toContain("Trials, 7-day track");
    expect(await checkAdminLists(createAdminClient())).toMatchObject({ state: "ok" });
  });

  it("is down when the 7-day track holds a step its page cannot read", async () => {
    stub.state.functions.admin_trial_tracks = () => ({
      data: [{ ...TRACK, steps: [{ key: "delivery_prices", done: null, at: null }] }],
      error: null,
    });
    const judged = await checkAdminLists(createAdminClient());
    expect(judged.state).toBe("down");
    expect(factLine(judged.detail, "en")).toContain("Trials, 7-day track");
  });
});

describe("the lists the check reads", () => {
  it("has an Arabic name and a page for every list the check reads", () => {
    for (const name of CHECKED_LISTS) {
      expect(LIST_PAGES[name]?.ar, name).toMatch(/[؀-ۿ]/);
      expect(LIST_PAGES[name]?.href, name).toMatch(/^\//);
    }
    expect(Object.keys(LIST_PAGES).sort()).toEqual([...CHECKED_LISTS].sort());
  });
});

describe("whether the demo store can take an order", () => {
  const answering = (...statuses: (number | null)[]) => {
    const asked: string[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      asked.push(String(url));
      const status = statuses[Math.min(asked.length, statuses.length) - 1];
      if (status === null || status === undefined) throw new Error("no answer");
      return new Response(null, { status });
    });
    return { fetcher, asked };
  };
  const rehearsal = (...answers: unknown[]) => {
    let n = 0;
    stub.state.functions.system_rehearse_order = () => ({ data: answers[Math.min(n++, answers.length - 1)], error: null });
  };

  it("is fine when the order went through and the order route answers", async () => {
    rehearsal({ ok: true });
    const { fetcher, asked } = answering(204);
    expect(await checkoutFault(createAdminClient(), "demo", fetcher)).toBeNull();
    expect(asked).toEqual([expect.stringMatching(/^https:\/\/.*demo.*\/api\/checkout\/orders$/)]);
    // Never an order through the front door: only a person's browser may.
    expect(fetcher.mock.calls.every((call) => ((call as unknown[])[1] as RequestInit | undefined)?.method === undefined)).toBe(true);
  });

  it("names the refusal when the database refuses the order twice", async () => {
    rehearsal({ ok: false, error: "P0001 boom" });
    expect(await checkoutFault(createAdminClient(), "demo", answering(204).fetcher)).toBe("P0001 boom");
  });

  it("forgives one refusal", async () => {
    rehearsal({ ok: false, error: "57P01 restarting" }, { ok: true });
    expect(await checkoutFault(createAdminClient(), "demo", answering(204).fetcher)).toBeNull();
  });

  it("is broken when the order route fails or is silent", async () => {
    rehearsal({ ok: true });
    expect(await checkoutFault(createAdminClient(), "demo", answering(500).fetcher)).toBe("the order route answers error 500");
    expect(await checkoutFault(createAdminClient(), "demo", answering(null).fetcher)).toBe("the order route does not answer");
  });

  it("has nothing to say with no demo store, or one with nothing to sell", async () => {
    rehearsal(null);
    expect(await checkoutFault(createAdminClient(), null, answering(500).fetcher)).toBeNull();
    expect(await checkoutFault(createAdminClient(), "demo", answering(204).fetcher)).toBeNull();
  });
});
