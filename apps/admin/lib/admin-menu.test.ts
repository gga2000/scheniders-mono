import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MENU, MY_WORK_SECTION, SETTINGS_SECTION, menuFor, activeLink, activeSection, linksFor, menuPages, pageTitle, waitingBadge } from "./admin-menu";

/** Every page of the console, as a path ("/leads/analytics"); pages with an id are left out. */
function consolePages(dir = join(__dirname, "..", "app", "(dashboard)"), base = ""): string[] {
  const pages: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!name.startsWith("[")) pages.push(...consolePages(full, `${base}/${name}`));
    } else if (name === "page.tsx") {
      pages.push(base || "/");
    }
  }
  return pages;
}

describe("the console menu", () => {
  it("has six places named in words, and Settings at the foot", () => {
    expect(MENU.map((s) => s.label)).toEqual(["Dashboard", "Merchants", "Leads", "Support", "Money", "Numbers"]);
    expect(SETTINGS_SECTION.label).toBe("Settings");
  });

  it("puts My work first for support staff, after Dashboard for super admins", () => {
    expect(menuFor("support_staff").map((s) => s.label)[0]).toBe("My work");
    expect(menuFor("super_admin").map((s) => s.label).slice(0, 2)).toEqual(["Dashboard", "My work"]);
    expect(menuFor(null).map((s) => s.label).slice(0, 2)).toEqual(["Dashboard", "My work"]);
    expect(activeSection("/my-work")?.label).toBe("My work");
    expect(pageTitle("/my-work")).toBe("My work");
  });

  it("calls leads Leads, never Prospects", () => {
    const words = [...MENU, SETTINGS_SECTION].flatMap((s) => [s.label, ...s.links.map((l) => l.label)]);
    expect(words.join(" ")).not.toMatch(/prospect/i);
  });

  it("reaches every page of the console", () => {
    const linked = new Set([...MENU, MY_WORK_SECTION, SETTINGS_SECTION].flatMap((s) => [s.href, ...s.links.map((l) => l.href)]));
    const missing = consolePages().filter((page) => !linked.has(page));
    expect(missing).toEqual([]);
  });

  it("opens each place on its first page", () => {
    for (const section of [...MENU, SETTINGS_SECTION]) {
      if (section.links.length > 0) expect(section.links[0]?.href).toBe(section.href);
    }
  });

  it("knows which place and page a path is on", () => {
    expect(activeSection("/")?.label).toBe("Dashboard");
    expect(activeSection("/merchants/0b6f")?.label).toBe("Merchants");
    expect(activeSection("/trials")?.label).toBe("Merchants");
    expect(activeSection("/paying")?.label).toBe("Merchants");
    expect(activeLink("/leads/analytics")).toBe("/leads/analytics");
    expect(activeLink("/leads/0b6f")).toBe("/leads");
    expect(activeSection("/whatsapp")?.label).toBe("Money");
    expect(activeSection("/team/0b6f")?.label).toBe("Settings");
    expect(activeSection("/login")).toBeNull();
  });

  it("names each page in the menu's words", () => {
    expect(pageTitle("/")).toBe("Dashboard");
    expect(pageTitle("/merchants")).toBe("Merchants");
    expect(pageTitle("/merchants/0b6f")).toBe("Merchants");
    expect(pageTitle("/billing")).toBe("Wallets");
    expect(pageTitle("/leads")).toBe("Leads");
    expect(pageTitle("/leads/analytics")).toBe("Lead numbers");
    expect(pageTitle("/activity")).toBe("Activity log");
    expect(pageTitle("/paying")).toBe("Paying shops");
    expect(pageTitle("/login")).toBeNull();
  });
});

// Design board d8: the frame follows the same عربي / EN choice as the pages.
describe("the menu in Arabic", () => {
  it("has an Arabic name for every place and page, and no two pages share one", () => {
    const items = [...MENU, MY_WORK_SECTION, SETTINGS_SECTION].flatMap((s) => [s, ...s.links]);
    for (const item of items) expect(item.labelAr, item.label).toMatch(/[\u0600-\u06FF]/);
    const names = menuPages().map((p) => p.labelAr);
    expect(new Set(names).size).toBe(names.length);
  });

  it("names the browser tab in the language asked for", () => {
    expect(pageTitle("/", "ar")).toBe("الرئيسية");
    expect(pageTitle("/merchants/0b6f", "ar")).toBe("المتاجر");
    expect(pageTitle("/payments", "ar")).toBe("الدفعات");
    expect(pageTitle("/login", "ar")).toBeNull();
  });
});

describe("links each login may open", () => {
  const money = MENU.find((s) => s.label === "Money");
  if (!money) throw new Error("no Money place");
  const labels = (role: Parameters<typeof linksFor>[1]) => linksFor(money, role).map((l) => l.label);

  it("leaves Wallets off the menu for support staff, whose login cannot read the wallets", () => {
    expect(labels("support_staff")).toEqual(["Payments to check", "WhatsApp costs"]);
    expect(menuPages("support_staff").map((p) => p.href)).not.toContain("/billing");
  });

  it("shows every link to a super admin, and while the role is still loading", () => {
    expect(labels("super_admin")).toEqual(["Payments to check", "Wallets", "WhatsApp costs", "Plans and prices"]);
    expect(labels(null)).toEqual(labels("super_admin"));
    expect(menuPages().map((p) => p.href)).toContain("/billing");
    expect(labels("support_staff")).not.toContain("Plans and prices");
  });
});

// Fermi B12 items 5 and 6 (Ali's pick A, 22 Nov): two new pages, nothing existing moves.
describe("the weekly numbers and the delivered rate", () => {
  const place = (label: string) => {
    const section = MENU.find((s) => s.label === label);
    if (!section) throw new Error(`no ${label} place`);
    return section;
  };

  it("puts Weekly numbers last under Numbers for every login, with Grow after it for super admins", () => {
    expect(linksFor(place("Numbers"), "support_staff").map((l) => l.label)).toEqual(["Our fees", "Orders by hour", "Weekly numbers"]);
    expect(linksFor(place("Numbers"), "super_admin").map((l) => l.label)).toEqual(["Our fees", "Orders by hour", "Weekly numbers", "Grow"]);
    expect(pageTitle("/weekly-numbers")).toBe("Weekly numbers");
  });

  it("puts Delivered rate and the All stores pages under Merchants for admins only, as their reads", () => {
    expect(linksFor(place("Merchants"), "super_admin").map((l) => l.label)).toEqual([
      "All merchants",
      "Trials",
      "Set-up calls",
      "Paying shops",
      "Shops at risk",
      "Delivered rate",
      "All orders",
      "All customers",
    ]);
    const support = linksFor(place("Merchants"), "support_staff").map((l) => l.label);
    expect(support).not.toContain("Delivered rate");
    expect(support).not.toContain("All orders");
    expect(support).not.toContain("All customers");
    expect(pageTitle("/delivered-rate")).toBe("Delivered rate");
    expect(pageTitle("/all-orders")).toBe("All orders");
    expect(pageTitle("/all-customers")).toBe("All customers");
  });
});

describe("the count beside a place", () => {
  it("counts what waits, and a 0 hides the badge", () => {
    expect(waitingBadge({ data: 3, isError: false }, "receipts to check", "the receipts")).toEqual({
      count: 3,
      label: "3 receipts to check",
    });
    expect(waitingBadge({ data: undefined, isError: false }, "receipts to check", "the receipts").count).toBe(0);
  });

  it("says what it could not check when the count's read failed, in place of a 0 that hides the badge", () => {
    expect(waitingBadge({ data: undefined, isError: true }, "receipts to check", "the receipts")).toEqual({
      count: null,
      label: "Could not check the receipts",
    });
    // A later read failed: the last count may be stale, so it is not shown as fact.
    expect(waitingBadge({ data: 4, isError: true }, "waiting on us", "the support inbox")).toEqual({
      count: null,
      label: "Could not check the support inbox",
    });
  });

  it("keeps its ? while a count that never answered is asked again", () => {
    // Round 25 UX new 1: pending again with no error for each try, so the badge read 0.
    expect(waitingBadge({ data: undefined, isError: false, errorUpdateCount: 1 }, "receipts to check", "the receipts")).toEqual({
      count: null,
      label: "Could not check the receipts",
    });
    // The first read, still running: no failure yet.
    expect(waitingBadge({ data: undefined, isError: false, errorUpdateCount: 0 }, "receipts to check", "the receipts").count).toBe(0);
    // A count it holds after an earlier failure is shown.
    expect(waitingBadge({ data: 2, isError: false, errorUpdateCount: 1 }, "receipts to check", "the receipts").count).toBe(2);
  });
});
