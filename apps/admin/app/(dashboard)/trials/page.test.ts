import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { hasPermission } from "@/lib/admin-permissions";
import { TRIAL_FOLLOW_UP_KEY, type TrialFollowUpRow } from "@/lib/trial-pipeline";
import type { AdminAction, AdminRole } from "@/types/admin";

/*
 * Round 12 (reliability new 10). A paused trial cannot be given days until
 * its pause is lifted, and Trials sent everyone to the shop page to lift it.
 * Support staff may not lift a pause and find no button there, so they are
 * told whom to ask instead.
 */

let role: AdminRole;
vi.mock("@/hooks/use-admin-auth", () => ({
  useCan: () => (action: AdminAction) => hasPermission(role, action),
}));
vi.mock("@/components/trials/trial-checks-panel", () => ({ TrialChecksPanel: () => null }));
// These checks are on the list the page always had; the 7-day track has its own.
vi.mock("@/components/trials/trials-view-switch", () => ({
  useTrialsView: () => ["list", () => {}],
  TrialsViewSwitch: () => null,
}));

/*
 * The page opens in Arabic (Ali, 16 Dec 2026). These tests read it in English
 * by picking English, as a person does with the page's switch; the Arabic
 * test picks Arabic.
 */
const pageLang = vi.hoisted(() => ({ lang: "en" as "en" | "ar" }));
vi.mock("@/lib/console-lang", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/console-lang")>()),
  useMerchantsLang: () => [pageLang.lang, () => {}],
}));

const { default: TrialsPage } = await import("./page");

const PAUSED_TRIAL = {
  id: "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f",
  business_name: "Najaf Gifts",
  slug: "najaf-gifts",
  plan: "starter",
  status: "limited",
  trial_ends_at: "2026-11-20T09:00:00.000Z",
  city: "Najaf",
  contact_email: null,
  created_at: "2026-11-13T09:00:00.000Z",
  balance_iqd: 0,
  days_remaining: 3,
  is_expired: false,
  trial_day: 4,
  paused: true,
};

function render(as: AdminRole, followUps?: TrialFollowUpRow[], failedRereads: readonly unknown[][] = []): string {
  role = as;
  const client = new QueryClient();
  client.setQueryData(["admin", "trials"], {
    trials: [PAUSED_TRIAL],
    summary: { total: 1, expiringSoon: 1, expired: 0, healthy: 0 },
  });
  if (followUps) client.setQueryData(TRIAL_FOLLOW_UP_KEY, followUps);
  // A re-read that failed after a read at 20:00 in Baghdad.
  for (const queryKey of failedRereads) {
    client.getQueryCache().find({ queryKey })?.setState({
      status: "error",
      error: new TypeError("Failed to fetch"),
      dataUpdatedAt: Date.parse("2026-11-22T17:00:00Z"),
    });
  }
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(TrialsPage)));
}

const FOLLOW_UP: TrialFollowUpRow = {
  id: PAUSED_TRIAL.id,
  trial_day: 5,
  days_remaining: 3,
  is_expired: false,
  groups: ["paused"],
  follow_up: {
    tenant_id: PAUSED_TRIAL.id,
    owner_phone: "07701234567",
    orders: 4,
    delivered: 1,
    shipped: true,
    whatsapp_sent: 12,
    whatsapp_cap: 200,
    prime_linked: false,
    trial_check: null,
    trial_check_decision: null,
    lock_reason: null,
    last_call: null,
  },
};

describe("a paused trial on Trials", () => {
  it("sends staff who may lift the pause to the shop page", () => {
    const html = render("super_admin");
    expect(html).toContain(`href="/merchants/${PAUSED_TRIAL.id}"`);
    // The chip is one word; what to do about it is on its hover title.
    expect(html).toMatch(/title="Lift the pause on the shop page to give days"[^>]*>Paused</);
    expect(html).not.toContain("Extend");
  });

  it("tells support staff, who cannot lift it, whom to ask", () => {
    const html = render("support_staff");
    expect(html).toMatch(/title="Ask a super admin to lift the pause"[^>]*>Paused</);
    expect(html).not.toContain("Lift the pause on the shop page");
    expect(html).not.toContain("Extend");
  });
});

// Fermi B12 item 1, concept A (Ali's pick, 22 Nov): chips above the list and
// one follow-up line under each shop; the row itself stays as it was.
describe("the trial bar on Trials", () => {
  it("scales to the trial's own 7 days and is amber in its last 3, not red", () => {
    const html = render("super_admin");
    expect(html).toMatch(/bg-amber-500 [^"]*" style="width:43%"/);
    expect(html).not.toContain("bg-red-500");
  });
});

describe("the follow-up line on Trials", () => {
  it("adds the chips and a line of facts under the unchanged row, with WhatsApp and Mark contacted", () => {
    const html = render("support_staff", [FOLLOW_UP]);
    for (const chip of ["All", "Day 1", "Day 3", "Ends today or tomorrow", "Locked", "Paused", "Not called"]) expect(html).toContain(`>${chip}<`);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("Day <span");
    expect(html).toMatch(/Day <span[^>]*>5<\/span>/);
    expect(html).not.toContain("5 of");
    expect(html).toContain("4, 1 delivered");
    expect(html).toContain("12/200");
    expect(html).toContain('href="https://wa.me/9647701234567"');
    expect(html).toContain("WhatsApp owner");
    expect(html).toContain("Mark contacted");
    expect(html).toContain("Copy report for WhatsApp");
    // The row above it is as it was.
    expect(html).toMatch(/title="Ask a super admin to lift the pause"[^>]*>Paused</);
    expect(html).toContain("Najaf Gifts");
  });

  it("shows the list as it was while the follow-up facts are not read", () => {
    const html = render("support_staff");
    expect(html).not.toContain("Not called");
    expect(html).not.toContain("WhatsApp owner");
    expect(html).toContain("Najaf Gifts");
    expect(html).toMatch(/title="Ask a super admin to lift the pause"[^>]*>Paused</);
  });

  it("keeps the list and its facts after a failed re-read, and says how old each is (round 22, R3-10)", () => {
    expect(render("support_staff", [FOLLOW_UP])).not.toContain("Could not refresh");
    const html = render("support_staff", [FOLLOW_UP], [["admin", "trials"], [...TRIAL_FOLLOW_UP_KEY]]);
    expect(html).toMatch(/Could not refresh the trials\. These numbers are from (Sun 22 Nov, )?20:00\./);
    expect(html).toMatch(/Could not refresh the follow-up facts\. These numbers are from (Sun 22 Nov, )?20:00\./);
    expect(html).toContain("Najaf Gifts");
    expect(html).not.toContain("Could not load the follow-up facts");
  });
});

describe("Trials in Arabic", () => {
  it("opens in Iraqi Arabic, left to right, with the Merchants page's switch", () => {
    pageLang.lang = "ar";
    const html = render("support_staff", [FOLLOW_UP]);
    pageLang.lang = "en";
    expect(html).toContain('<div lang="ar">');
    expect(html).toContain(">التجارب</h1>");
    expect(html).toMatch(/title="اطلب من سوبر أدمن يشيل الإيقاف"[^>]*>متوقف مؤقتاً</);
    expect(html).toContain(">الكل<");
    expect(html).toContain(">EN</button>");
    // Shop names, numbers and amounts stay as they are.
    expect(html).toContain("Najaf Gifts");
    expect(html).toContain("12/200");
    // Left to right in both languages: no page-level direction (names keep their own dir="auto").
    expect(html).not.toMatch(/\sdir="(rtl|ltr)"/);
  });
});
