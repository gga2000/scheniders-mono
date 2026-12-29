// @vitest-environment jsdom
// The bars on top of the t2 looks. On the home page those of Livery and Night
// desk have no ground of their own until the page moves. Under a finger that
// ground fades in; a page that opens further down, as on the way back from a
// product, has it at once, or its photos would show through the shop's name
// for a moment. The cart in every bar says how much lies in it, and no name in
// the bar takes its place. The menus have room for eight categories, and count
// them only where it says something. And the line in a footer breaks after its
// comma.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientSectionContext, SectionRenderContext } from "../../_types";
import { useCart } from "../../helpers/cart-store";
import { StoreBaseProvider } from "../../helpers/store-context";
import siteFooter from "../../site_footer";
import siteHeader from "../../site_header";
import { EnamelFooter, EnamelHeader } from "./enamel/chrome.client";
import { ONE_LINE_OF_LINKS } from "./kit";
import { LiveryFooter, LiveryHeader } from "./livery/chrome.client";
import { NightFooter, NightHeader } from "./nightdesk/chrome.client";
import { VoltFooter, VoltHeader } from "./volt/chrome.client";
import { WorkshopFooter, WorkshopHeader } from "./workshop/chrome.client";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ctx = {
  tenant: { id: "t1", business_name: "متجر دجلة" },
  runtime: { page_id: "home", locale: "ar", now: new Date("2026-12-28T09:00:00Z") },
} as unknown as ClientSectionContext;

describe.each([
  ["Livery", LiveryHeader],
  ["Night desk", NightHeader],
])("%s's bar", (_, Header) => {
  const open = (scrollY: number, overHero = true) => {
    vi.stubGlobal("scrollY", scrollY);
    render(
      <StoreBaseProvider base="">
        <Header props={siteHeader.defaultProps} ctx={ctx} categories={[]} overHero={overHero} />
      </StoreBaseProvider>,
    );
    const bar = document.querySelector("header") as HTMLElement;
    return {
      ground: () => (bar.dataset.bare === undefined ? "ground" : "bare"),
      fades: () => bar.className.includes("transition-colors"),
      to: (y: number) =>
        act(() => {
          vi.stubGlobal("scrollY", y);
          window.dispatchEvent(new Event("scroll"));
        }),
    };
  };

  it("gets its ground little by little when the shopper moves the page", () => {
    const bar = open(0);
    expect([bar.ground(), bar.fades()]).toEqual(["bare", true]);
    bar.to(30);
    expect([bar.ground(), bar.fades()]).toEqual(["ground", true]);
  });

  it("keeps its ground when the opening is hidden or stands further down", () => {
    expect(open(0, false).ground()).toBe("ground");
  });

  it.each([
    ["is drawn further down", 700, 700],
    ["is moved there by the browser", 0, 700],
  ])("has it at once in a page that %s, and gives it up little by little", (_scene, drawn, moved) => {
    const bar = open(drawn);
    bar.to(moved);
    expect([bar.ground(), bar.fades()]).toEqual(["ground", false]);
    for (const y of [560, 420, 280, 140, 0]) bar.to(y);
    expect([bar.ground(), bar.fades()]).toEqual(["bare", true]);
  });
});

describe.each([
  ["Volt", VoltHeader],
  ["Night desk", NightHeader],
  ["Enamel", EnamelHeader],
  ["Livery", LiveryHeader],
  ["Workshop", WorkshopHeader],
])("the cart in %s's bar", (_, Header) => {
  const cart = () => {
    render(
      <StoreBaseProvider base="">
        <Header props={siteHeader.defaultProps} ctx={ctx} categories={[]} />
      </StoreBaseProvider>,
    );
    return screen.getByRole("link", { name: /^السلة/ });
  };

  beforeEach(async () => {
    window.localStorage.clear();
    await useCart.persist.rehydrate();
    useCart.setState({ items: [] });
  });
  afterEach(() => useCart.setState({ items: [] }));

  it("is only its sign while nothing lies in it", () => {
    expect(cart().textContent).not.toMatch(/\d/);
  });

  it("shows how many things lie in it, and is still named as the cart", () => {
    useCart.setState({ items: [{ id: "p1", product_id: "p1", variant_id: null, name: "سماعة", price: 25_000, quantity: 3, image_url: null }] });
    const link = cart();
    expect(link.textContent).toContain("3");
    expect(link.getAttribute("aria-label") ?? link.textContent).toMatch(/^السلة.*3/);
  });

  // On a small computer eight long names have no room beside the shop's own: those that find none go under the line, out of sight.
  it("keeps its place beside a line of names that is cut, not widened", () => {
    const link = cart();
    const names = document.querySelector("header nav") as HTMLElement;
    expect(ONE_LINE_OF_LINKS.split(" ")).toEqual(expect.arrayContaining(["h-12", "min-w-0", "flex-wrap", "overflow-hidden"]));
    expect(names.matches(".min-w-0.flex-wrap.overflow-hidden")).toBe(true);
    expect(names.contains(link)).toBe(false);
  });
});

describe("the menu", () => {
  /** Opens it in a shop with `held.length` categories that hold so many products each. */
  const menu = (look_id: string, held: number[]) => {
    const categories = held.map((_, i) => ({ id: `c${i}`, name: `تصنيف ${"abcdefghij"[i]}`, slug: `c${i}`, image_url: null }));
    const shop = {
      ...ctx,
      products: [],
      categories,
      category_covers: Object.fromEntries(held.map((count, i) => [`c${i}`, { count, image: null }])),
    } as unknown as SectionRenderContext;
    render(<StoreBaseProvider base="">{createElement(siteHeader.render, { props: { ...siteHeader.defaultProps, look_id }, ctx: shop })}</StoreBaseProvider>);
    fireEvent.click(screen.getByRole("button", { name: "القائمة" }));
    return [...screen.getByRole("dialog").querySelectorAll<HTMLAnchorElement>("a[href^='/categories/']")].map((a) => a.textContent ?? "");
  };
  const nine = Array.from({ length: 9 }, () => 12);

  it.each(["t2_volt", "t2_nightdesk", "t2_enamel", "t2_livery", "t2_workshop"])("of %s lists eight categories", (id) => {
    expect(menu(id, nine)).toHaveLength(8);
  });

  it("of Volt is a phone's home screen: an app for every category, the shop's own links in the dock", () => {
    const categories = [
      { id: "c1", href: "/categories/phones", label: "موبايلات", count: 3, image: "https://shop.supabase.co/storage/v1/object/public/phone.jpg" },
      { id: "c2", href: "/categories/audio", label: "سماعات", count: 2, image: null },
    ];
    const nav_links = [...siteHeader.defaultProps.nav_links, { label_i18n: { ar: "منو احنا", en: "About us" }, href: "/about" }];
    const open = (shown: typeof categories) => {
      cleanup();
      render(
        <StoreBaseProvider base="">
          <VoltHeader props={{ ...siteHeader.defaultProps, nav_links }} ctx={ctx} categories={shown} />
        </StoreBaseProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "القائمة" }));
      const rows = (selector: string) => [...screen.getByRole("dialog").querySelectorAll<HTMLAnchorElement>(`${selector} a`)];
      return { apps: rows(".vh-apps"), dock: rows(".vh-dock") };
    };
    const { apps, dock } = open(categories);
    expect(apps.map((a) => [a.getAttribute("href"), a.querySelector(".vh-label")?.textContent, a.querySelectorAll("img").length])).toEqual([
      ["/categories/phones", "موبايلات", 1],
      // Without a photo it has its first letter, as a product has.
      ["/categories/audio", "سماعات", 0],
    ]);
    expect(dock.map((a) => a.textContent)).toEqual([...siteHeader.defaultProps.nav_links.map((l) => l.label_i18n.ar), "منو احنا"]);
    // Every page the shop has by itself has a sign of its own.
    expect(new Set(dock.map((a) => a.querySelector("path")?.getAttribute("d"))).size).toBe(dock.length);
    fireEvent.click(screen.getByRole("button", { name: "سدّ" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    // A shop with no categories yet still has one app to tap.
    expect(open([]).apps.map((a) => a.getAttribute("href"))).toEqual(["/products"]);
  });

  it.each(["t2_nightdesk", "t2_workshop"])("of %s says how many products each holds, but not while one holds a single product", (id) => {
    expect(menu(id, [12, 5, 30]).map((row) => row.replace(/\D/g, ""))).toEqual(["12", "5", "30"]);
    cleanup();
    expect(menu(id, [12, 1, 30]).map((row) => row.replace(/\D/g, ""))).toEqual(["", "", ""]);
  });
});

describe.each([
  ["Volt", VoltFooter],
  ["Night desk", NightFooter],
  ["Enamel", EnamelFooter],
  ["Livery", LiveryFooter],
  ["Workshop", WorkshopFooter],
])("the line in %s's footer", (_, Footer) => {
  /** Where the line may break, as «/». In one piece of text, or it could not be typed on in the editor's preview. */
  const breaks = (ar: string): string => {
    render(
      <StoreBaseProvider base="">
        <Footer props={{ ...siteFooter.defaultProps, tagline_i18n: { ar } }} ctx={ctx} />
      </StoreBaseProvider>,
    );
    const line = document.querySelector("[data-i18n-field=tagline_i18n]") as HTMLElement;
    expect([...line.childNodes].map((node) => node.nodeType)).toEqual([Node.TEXT_NODE]);
    return (line.textContent ?? "").replace(/ /g, "/").replace(/\u00a0/g, " ");
  };

  it("breaks after its comma, and not inside a phrase", () => {
    expect(breaks("منتجات مختارة، تدفع لما تستلم")).toBe("منتجات مختارة،/تدفع لما تستلم");
  });

  it("breaks between any two words of a phrase that is longer than a phone's row", () => {
    expect(breaks("كل شي يحتاجه بيتك من الثلاجة للغسالة وبأسعار تناسبك، ونوصل لكل العراق")).toBe(
      "كل/شي/يحتاجه/بيتك/من/الثلاجة/للغسالة/وبأسعار/تناسبك،/ونوصل لكل العراق",
    );
  });
});
