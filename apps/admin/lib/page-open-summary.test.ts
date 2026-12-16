import { describe, expect, it } from "vitest";
import { summarisePageOpens, type PageOpensAnswer } from "./page-open-summary";

const row = (page: string, opens: number, name: string, first_day = "2026-12-01") => ({ page, admin_user_id: name, opens, first_day, name });
const MENU = [
  { href: "/merchants", label: "Merchants" },
  { href: "/usage", label: "Orders by hour" },
  { href: "/whatsapp-costs", label: "WhatsApp costs" },
];
const label = (page: string) => MENU.find((m) => m.href === page)?.label ?? null;

describe("pages staff open (the page-open rule)", () => {
  const answer: PageOpensAnswer = {
    days: 14,
    opens: [row("/merchants", 120, "Ali"), row("/merchants", 30, "Noor"), row("/usage", 3, "Ali"), row("/merchants/[id]", 9, "Ali")],
  };

  it("adds each page's opens over people, most opened first, the biggest opener named first", () => {
    const summary = summarisePageOpens(answer, MENU, "2026-12-16", label);
    expect(summary.pages.map((p) => [p.page, p.opens])).toEqual([
      ["/merchants", 150],
      ["/merchants/[id]", 9],
      ["/usage", 3],
    ]);
    expect(summary.pages[0]?.people).toEqual(["Ali", "Noor"]);
    expect(summary.pages[1]?.label).toBe("/merchants/[id]");
  });

  it("names the menu pages under 5 opens, a page nobody opened too, once two weeks are counted", () => {
    const summary = summarisePageOpens(answer, MENU, "2026-12-16", label);
    expect(summary.ruleReady).toBe(true);
    expect(summary.few.map((p) => [p.label, p.opens])).toEqual([
      ["WhatsApp costs", 0],
      ["Orders by hour", 3],
    ]);
  });

  it("judges nothing before two weeks are counted", () => {
    const fresh = { days: 14, opens: [row("/usage", 1, "Ali", "2026-12-10")] };
    expect(summarisePageOpens(fresh, MENU, "2026-12-16", label)).toMatchObject({ ruleReady: false, few: [] });
    expect(summarisePageOpens({ days: 14, opens: [] }, MENU, "2026-12-16", label)).toMatchObject({ countingSince: null, ruleReady: false });
  });
});
