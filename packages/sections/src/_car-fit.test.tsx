// @vitest-environment jsdom
// =====================================================================
// «يركب على سيارتك؟» (looks/t2/livery)
// =====================================================================
// The merchant writes a product's cars on the product; the shopper writes
// their own car once. The top of the shop, the cards and the product page
// answer from the list, and hand everything it does not say to WhatsApp.
// The store never says that a part does not fit.
// =====================================================================

import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { resolveProductAttributes, type ProductAttributeDef } from "@scheniders/shared";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { drawInTestBrowser } from "./_every-section";
import { StoreBaseProvider } from "./helpers/store-context";
import { fixtureTenant } from "./_pdp-fixtures";
import car_check from "./looks/t2/livery/car_check";
import car_picker from "./looks/t2/livery/car_picker";
import { savedCar } from "./looks/t2/livery/use-car";
import product_facts from "./looks/t2/product_facts";
import product_grid from "./product_grid";
import type { Product } from "./types";

const FITS: ProductAttributeDef = { id: "d-fits", key: "fits_car", kind: "text", name_i18n: { ar: "يركب على", en: "Fits" }, is_filterable: false, is_comparable: false, display_order: 1, category_ids: null };
const PIECES: ProductAttributeDef = { ...FITS, id: "d-pieces", key: "pieces", name_i18n: { ar: "القطع" }, display_order: 2 };

function part(id: string, name: string, cars?: string, pieces?: string): Product {
  const values = [
    ...(cars ? [{ product_id: id, attribute_def_id: FITS.id, value: { ar: cars } }] : []),
    ...(pieces ? [{ product_id: id, attribute_def_id: PIECES.id, value: { ar: pieces } }] : []),
  ];
  return {
    id,
    slug: id,
    name,
    price: 25000,
    stock_quantity: 9,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://shop.supabase.co/${id}.jpg`,
    ...(values.length > 0 ? { attributes: resolveProductAttributes([FITS, PIECES], values) } : {}),
  } as Product;
}

const MATS = part("mats", "دعاسات", "كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018", "4");
const HOLDER = part("holder", "حامل موبايل", "كل السيارات");
const BULBS = part("bulbs", "لايتات", "تويوتا كورولا 2010 لحد 2013");
const SPRAY = part("spray", "رشاش");

const noNumber = { ...fixtureTenant, store_config: {} };

function draw<P>(def: SectionDefinition<P>, over: Partial<SectionRenderContext>, props: Partial<NoInfer<P>> = {}) {
  const ctx = {
    tenant: fixtureTenant,
    products: [MATS, HOLDER, BULBS, SPRAY],
    categories: [],
    runtime: { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") },
    ...over,
  } as unknown as SectionRenderContext;
  return render(<StoreBaseProvider base="">{createElement(def.render, { props: { ...def.defaultProps, ...props }, ctx })}</StoreBaseProvider>).container;
}

const drive = (name: string, year = "") => window.localStorage.setItem("schn-my-car", JSON.stringify({ name, year }));
const chatText = (root: Element) => decodeURIComponent(root.querySelector('a[href^="https://wa.me/"]')?.getAttribute("href") ?? "");

drawInTestBrowser();
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("a product page", () => {
  const check = (product: Product, over: Partial<SectionRenderContext> = {}) => draw(car_check, { product, ...over });

  it("says it fits, with the years, once the shopper writes a car on the list", () => {
    const page = check(MATS);
    expect(page.querySelector("[role=status]")?.textContent).toBe("");
    fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: "سبورتاج" } });
    expect(page.querySelector("[role=status]")?.textContent).toBe("يركب على كيا سبورتج 2016 لحد 2022. اكتب الموديل ونتأكد.");
    fireEvent.change(screen.getByLabelText("الموديل"), { target: { value: "٢٠١٨" } });
    expect(page.querySelector("[role=status]")?.textContent).toBe("يركب على كيا سبورتج 20182016 لحد 2022");
    // The list itself stays in sight.
    expect(screen.getByRole("heading", { name: "يركب على" }).parentElement?.textContent).toContain("هيونداي توسانمن 2018");
  });

  it("asks the shop about a car or a year that is not on the list, and never says no", () => {
    drive("كيا سبورتج", "2010");
    const page = check(MATS);
    expect(page.querySelector("[role=status]")?.textContent).toBe("مكتوب لموديلات 2016 لحد 2022. اسألنا ونتأكد وياك.");
    expect(chatText(page)).toContain("هلو، «دعاسات» يركب على كيا سبورتج 2010؟");
    fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: "فورد فيوجن" } });
    expect(page.querySelector("[role=status]")?.textContent).toBe("فورد فيوجن 2010 مو بالقائمة. اسألنا ونتأكد وياك.");
    expect(page.textContent).not.toMatch(/ما يركب|ميركب/);
  });

  it("keeps the question to the shop quiet beside the page's own button, until the list has nothing to say", () => {
    const loud = (page: Element) => page.querySelector('a[href^="https://wa.me/"], button')?.classList.contains("bg-bk-primary");
    const page = check(MATS);
    expect(loud(page)).toBe(false);
    const car = screen.getByLabelText("سيارتك");
    fireEvent.change(car, { target: { value: "كيا سبورتج" } });
    expect(loud(page)).toBe(false);
    fireEvent.change(car, { target: { value: "فورد فيوجن" } });
    expect(loud(page)).toBe(true);
    cleanup();
    // No list on the product: only the shop can answer, once the car is written.
    window.localStorage.clear();
    expect(loud(check(SPRAY))).toBe(false);
    cleanup();
    drive("كيا سبورتج");
    expect(loud(check(SPRAY))).toBe(true);
  });

  it("answers for every car without asking for one", () => {
    const page = check(HOLDER);
    expect(page.textContent).toContain("يركب على كل السيارات");
    expect(screen.queryByLabelText("سيارتك")).toBeNull();
  });

  it("works from the list in a shop without a number, and shows nothing with neither", () => {
    drive("هيونداي توسان", "2020");
    const page = check(MATS, { tenant: noNumber });
    expect(page.querySelector("[role=status]")?.textContent).toContain("يركب على هيونداي توسان 2020");
    expect(page.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    cleanup();
    expect(check(SPRAY, { tenant: noNumber }).querySelector("section")).toBeNull();
    cleanup();
    // Without a list the plate is still a question to the shop.
    expect(chatText(check(SPRAY))).toContain("«رشاش»");
  });

  it("lists the cars once: in the facts only when nothing else on the page does", () => {
    const runtime = (types: string[]) => ({ page_id: "product", breakpoint: "mobile", locale: "ku", now: new Date(), page_section_types: types }) as unknown as SectionRenderContext["runtime"];
    const alone = draw(product_facts, { product: MATS, runtime: runtime(["product_facts"]) }, { style: "tiles" });
    expect(alone.querySelector("dl")?.textContent).toContain("كيا سبورتج 2016 تا 2022");
    cleanup();
    const beside = draw(product_facts, { product: MATS, runtime: runtime(["product_facts", "car_check"]) }, { style: "tiles" });
    expect(beside.querySelector("dl")?.textContent).toBe("القطع4");
  });
});

describe("the top of the shop", () => {
  const plate = () => screen.getByLabelText("سيارتك");
  /** The cars in the list under the plate. */
  const offered = (page: Element) => [...page.querySelectorAll(".lv-plate + ul button")].map((b) => b.textContent);

  it("offers the cars written on the products first, and shows what fits the one tapped", () => {
    const page = draw(car_picker, {});
    // The road stays clear until the shopper goes to the plate.
    expect(offered(page)).toEqual([]);
    fireEvent.focus(plate());
    expect(offered(page).slice(0, 3)).toEqual(["كيا سبورتج", "هيونداي توسان", "تويوتا كورولا"]);
    expect(page.querySelector("[data-car-found]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "كيا سبورتج" }));
    expect(page.querySelector("[data-car-found] h2")?.textContent).toBe("يركب على كيا سبورتج");
    const found = [...page.querySelectorAll("[data-car-found] li")].map((li) => li.textContent ?? "");
    // Its own part first (with the years it is written for), then what fits every car, then the shop.
    expect(found[0]).toContain("دعاسات");
    expect(found[0]).toContain("2016 لحد 2022");
    expect(found[1]).toContain("حامل موبايل");
    expect(found[2]).toContain("اسألنا على واتساب");
    expect(found.join(" ")).not.toContain("لايتات");
    // The car is written on the plate and kept, and the list has closed.
    expect((plate() as HTMLInputElement).value).toBe("كيا سبورتج");
    expect(savedCar().name).toBe("كيا سبورتج");
    expect(offered(page)).toEqual([]);
  });

  it("narrows the list to what is typed, and says how many products fit", () => {
    const page = draw(car_picker, {});
    fireEvent.focus(plate());
    fireEvent.change(plate(), { target: { value: "توس" } });
    expect(offered(page)[0]).toBe("هيونداي توسان");
    fireEvent.click(screen.getByRole("button", { name: "هيونداي توسان" }));
    const fitting = page.querySelectorAll("[data-car-found] li").length - 1;
    expect(screen.getByRole("button", { name: `شنو يركب عليها؟${fitting}` })).toBeTruthy();
  });

  it("puts the merchant's own cars before the rest", () => {
    const page = draw(car_picker, {}, { cars: ["تاتا زينون"] });
    fireEvent.focus(plate());
    expect(offered(page)[0]).toBe("تاتا زينون");
  });

  it("stays a question to the shop when no product carries a list", () => {
    drive("Kia Sportage", "2018");
    const page = draw(car_picker, { products: [SPRAY] });
    expect(page.querySelector("[data-car-found]")).toBeNull();
    expect(chatText(page)).toContain("هلو، سيارتي كيا سبورتج 2018. شنو عندكم يركب عليها؟");
    expect(page.querySelector('a[href^="/search"]')?.getAttribute("href")).toBe(`/search?q=${encodeURIComponent("كيا سبورتج")}`);
  });
});

describe("a card", () => {
  const grid = () => draw(product_grid, {}, { look_id: "t2_livery" });
  const card = (page: Element, name: string) => [...page.querySelectorAll("article")].find((a) => a.textContent?.includes(name));

  it("says it fits the shopper's car, on that car's parts only", async () => {
    drive("كيا سبورتج", "2020");
    const page = grid();
    await waitFor(() => expect(card(page, "دعاسات")?.textContent).toContain("يركب على سيارتك"));
    for (const other of ["حامل موبايل", "لايتات", "رشاش"]) expect(card(page, other)?.textContent).not.toContain("يركب على سيارتك");
  });

  it("asks for the details only for a look whose card reads them", () => {
    const need = product_grid.needsProductAttributes as (raw: unknown) => boolean;
    expect(need({ look_id: "t2_livery" })).toBe(true);
    expect(need({ look_id: "t2_nightdesk" })).toBe(false);
    expect(need({ card_style: "catalog", key_spec_attribute: "ram" })).toBe(true);
    expect(need({})).toBe(false);
  });
});
