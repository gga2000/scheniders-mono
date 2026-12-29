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
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { resolveProductAttributes, type ProductAttributeDef } from "@scheniders/shared";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { drawInTestBrowser } from "./_every-section";
import { StoreBaseProvider } from "./helpers/store-context";
import { fixtureTenant } from "./_pdp-fixtures";
import car_check from "./looks/t2/livery/car_check";
import car_picker from "./looks/t2/livery/car_picker";
import { LIVERY_PARTS } from "./looks/t2/livery/css";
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
  const plate = () => screen.queryByLabelText<HTMLInputElement>("سيارتك");
  const year = () => screen.getByLabelText<HTMLInputElement>("الموديل");
  /** How far the plate's own strip runs, and what stands on it. */
  const filled = (page: Element) => page.querySelector<HTMLElement>(".lv-mine")?.dataset.yes;
  const unsure = (page: Element) => page.querySelector<HTMLElement>(".lv-mine")?.dataset.unsure;
  const lid = (page: Element) => page.querySelector<HTMLElement>(".lv-lid");
  const answer = (page: Element) => page.querySelector("[role=status]")?.textContent;
  const chat = (page: Element) => page.querySelector('a[href^="https://wa.me/"]');
  const carsLine = (list: Element | null) => list?.querySelector("summary .lv-names")?.textContent;

  it("says it fits, with the years, once the shopper writes a car on the list", () => {
    const page = check(MATS);
    expect(answer(page)).toBe("");
    fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: "سبورتاج" } });
    expect(answer(page)).toBe("يركب على كيا سبورتج 2016 لحد 2022. اكتب الموديل ونتأكد.");
    fireEvent.change(year(), { target: { value: "٢٠١٨" } });
    expect(answer(page)).toBe("يركب على كيا سبورتج 2018");
    // The plate stays under the shopper's fingers.
    expect(plate()?.value).toBe("سبورتاج");
  });

  it("fills the plate as far as the list says yes: the car, and the year once it is written", () => {
    const page = check(MATS);
    expect(filled(page)).toBeUndefined();
    fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: "كيا سبورتج" } });
    expect(filled(page)).toBe("car");
    expect(lid(page)?.querySelector(".lv-said")?.textContent).toBe("كيا سبورتج");
    // The years it is written for stand where the shopper's own goes.
    expect(year().placeholder).toBe("2016 لحد 2022");
    fireEvent.change(year(), { target: { value: "2018" } });
    expect(filled(page)).toBe("whole");
    expect(lid(page)?.querySelector(".lv-said")?.textContent).toBe("كيا سبورتج 2018");
    // Nothing is left to say in a line of its own, nor the car twice.
    expect(page.querySelector("[role=status] p:not(.sr-only)")).toBeNull();
    expect(page.querySelector("[data-answered]")).not.toBeNull();
    fireEvent.change(year(), { target: { value: "2010" } });
    expect(filled(page)).toBeUndefined();
    expect(page.querySelector("[data-answered]")).toBeNull();
  });

  it("puts a question mark on the plate where the list does not say, as large as the tick", () => {
    drive("كيا سبورتج", "2010");
    const page = check(MATS);
    expect(unsure(page)).toBe("whole");
    expect(lid(page)?.textContent).toBe("؟مكتوب لموديلات 2016 لحد 2022غيّرهاكيا سبورتج 2010");
    expect(lid(page)?.querySelector(".lv-tick")).toBeNull();
    // The way to the shop hangs on it, and reads as one thing with it.
    expect(page.querySelector(".lv-mine")?.hasAttribute("data-joined")).toBe(true);
    expect(chat(page)?.classList.contains("lv-next")).toBe(true);
    // A tap opens the plate again, and nothing covers what is being written.
    fireEvent.click(lid(page) as HTMLElement);
    expect(document.activeElement).toBe(plate());
    expect(lid(page)).toBeNull();
    fireEvent.change(plate() as HTMLElement, { target: { value: "فورد فيوجن" } });
    expect(lid(page)).toBeNull();
    act(() => plate()?.blur());
    expect(lid(page)?.textContent).toBe("؟مو بالقائمةغيّرهافورد فيوجن 2010");
    // Without a year the year stays open: the shop will ask for it.
    fireEvent.change(year(), { target: { value: "" } });
    expect(unsure(page)).toBe("car");
    expect(year().placeholder).toBe("مثل 2021");
    // The right year turns it into a yes.
    cleanup();
    drive("كيا سبورتج", "2010");
    const again = check(MATS);
    fireEvent.change(year(), { target: { value: "2018" } });
    expect(unsure(again)).toBeUndefined();
    expect(filled(again)).toBe("whole");
    expect(chat(again)).toBeNull();
  });

  it("asks for the model of a make alone, and says nothing to two letters", () => {
    const page = check(MATS);
    const car = screen.getByLabelText("سيارتك");
    fireEvent.change(car, { target: { value: "فو" } });
    expect(unsure(page)).toBeUndefined();
    expect(answer(page)).toBe("");
    fireEvent.change(car, { target: { value: "كيا" } });
    expect(answer(page)).toBe("اكتب نوع السيارة هم، مثل كيا سبورتج.");
    expect(page.querySelector("[role=status] p")).not.toBeNull();
    expect(lid(page)).toBeNull();
    expect(chat(page)).toBeNull();
  });

  it("goes on to the year when the car picked hangs on it, and lets go of it at the fourth digit", () => {
    const page = check(MATS);
    const car = screen.getByLabelText("سيارتك");
    act(() => car.focus());
    fireEvent.click(screen.getByRole("button", { name: "كيا سبورتج" }));
    expect(document.activeElement).toBe(year());
    fireEvent.change(year(), { target: { value: "201" } });
    expect(document.activeElement).toBe(year());
    fireEvent.change(year(), { target: { value: "2018" } });
    expect(document.activeElement).not.toBe(year());
    expect(filled(page)).toBe("whole");
    // A car without years is answered by the tap alone.
    cleanup();
    window.localStorage.clear();
    const box = check(part("box", "صندوق", "نيسان باترول"));
    act(() => screen.getByLabelText("سيارتك").focus());
    fireEvent.click(screen.getByRole("button", { name: "نيسان باترول" }));
    expect(filled(box)).toBe("whole");
    expect(document.activeElement).not.toBe(year());
  });

  it("answers at once when the car is known already, and a tap on the answer opens the plate again", () => {
    drive("كيا سبورتج", "2020");
    const page = check(MATS);
    expect(filled(page)).toBe("whole");
    fireEvent.click(lid(page) as HTMLElement);
    expect(document.activeElement).toBe(plate());
    // Never a cover over the field that is being written in.
    expect(filled(page)).toBeUndefined();
    expect(plate()?.value).toBe("كيا سبورتج");
    act(() => plate()?.blur());
    expect(filled(page)).toBe("whole");
    // Another product reads another answer: here the plate and what to do next.
    cleanup();
    expect(filled(check(BULBS))).toBeUndefined();
    expect(plate()?.value).toBe("كيا سبورتج");
  });

  it("asks the shop about a car or a year that is not on the list, and never says no", () => {
    drive("كيا سبورتج", "2010");
    const page = check(MATS);
    expect(answer(page)).toBe("كيا سبورتج 2010: مكتوب لموديلات 2016 لحد 2022. اسألنا ونتأكد وياك.");
    expect(chatText(page)).toContain("هلو، «دعاسات» يركب على كيا سبورتج 2010؟");
    fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: "فورد فيوجن" } });
    expect(answer(page)).toBe("فورد فيوجن 2010: مو بالقائمة. اسألنا ونتأكد وياك.");
    expect(page.textContent).not.toMatch(/ما يركب|ميركب/);
  });

  it("shows the way to the shop only when the list has nothing to say, and quieter than the page's own button", () => {
    const page = check(MATS);
    expect(chat(page)).toBeNull();
    const car = screen.getByLabelText("سيارتك");
    fireEvent.change(car, { target: { value: "كيا سبورتج" } });
    expect(chat(page)).toBeNull();
    fireEvent.change(car, { target: { value: "فورد فيوجن" } });
    expect(chat(page)?.textContent).toBe("اسألنا على واتساب");
    expect(chat(page)?.classList.contains("bg-bk-primary")).toBe(false);
  });

  it("says before the car is written that the shop answers, on a product without a list", () => {
    const page = check(SPRAY);
    expect(page.textContent).toContain("اكتب سيارتك ونتأكد وياك على واتساب.");
    expect(chat(page)).toBeNull();
    fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: "كيا سبورتج" } });
    expect(page.textContent).not.toContain("اكتب سيارتك ونتأكد");
    expect(chatText(page)).toContain("هلو، «رشاش» يركب على كيا سبورتج؟");
    // It has no list the car could be missing from.
    expect(lid(page)?.textContent).toBe("؟نتأكد وياككيا سبورتج");
    expect(answer(page)).toBe("كيا سبورتج: اسألنا ونتأكد وياك.");
  });

  it("answers for every car without asking for one", () => {
    const page = check(HOLDER);
    expect(page.querySelector(".lv-every")?.textContent).toBe("يركب على كل السيارات");
    expect(page.querySelector("h2")).toBeNull();
    expect(plate()).toBeNull();
  });

  it("asks for no car on a product that is sold out, and still names the cars it fits", () => {
    drive("كيا سبورتج", "2020");
    const page = check({ ...MATS, stock_quantity: 0 });
    expect(plate()).toBeNull();
    expect(page.querySelector("h2, .lv-mine, .lv-every, [role=status]")).toBeNull();
    expect(carsLine(page)).toBe("يركب على كيا\u00a0سبورتج، هيونداي\u00a0توسان");
    cleanup();
    expect(check({ ...SPRAY, stock_quantity: 0 }).querySelector("section")).toBeNull();
    cleanup();
    expect(check({ ...HOLDER, stock_quantity: 0 }).querySelector(".lv-every")?.textContent).toBe("يركب على كل السيارات");
  });

  it("works from the list in a shop without a number, and shows nothing with neither", () => {
    drive("هيونداي توسان", "2010");
    const page = check(MATS, { tenant: noNumber });
    expect(answer(page)).toBe("هيونداي توسان 2010: مكتوب لموديلات من 2018.");
    expect(unsure(page)).toBe("whole");
    expect(chat(page)).toBeNull();
    expect(page.querySelector("[data-joined]")).toBeNull();
    cleanup();
    expect(check(SPRAY, { tenant: noNumber }).querySelector("section")).toBeNull();
  });

  it("names the cars of the list in one line, and opens it with the years on a tap", () => {
    const list = (cars: string) => {
      cleanup();
      return check(part("p", "قطعة", cars)).querySelector("details");
    };
    const line = (cars: string) => carsLine(list(cars));
    const mats = list("كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018");
    // The words of one car never part at the end of a line.
    expect(carsLine(mats)).toBe("يركب على كيا\u00a0سبورتج، هيونداي\u00a0توسان");
    expect([...(mats?.querySelectorAll("li") ?? [])].map((li) => li.textContent)).toEqual(["كيا سبورتج2016 لحد 2022", "هيونداي توسانمن 2018"]);
    // One car over the two is written out: a number would take its room.
    expect(line("كيا سبورتج، هيونداي توسان، تويوتا كورولا")).toBe("يركب على كيا\u00a0سبورتج، هيونداي\u00a0توسان، تويوتا\u00a0كورولا");
    expect(line("كيا سبورتج، هيونداي توسان، تويوتا كورولا، نيسان صني")).toBe("يركب على كيا\u00a0سبورتج، هيونداي\u00a0توسان، وبعد\u00a02");
    // The same car for two spans of years is one car.
    expect(line("كيا سبورتج 2011 لحد 2015، كيا سبورتج من 2019")).toBe("يركب على كيا\u00a0سبورتج");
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
    expect(screen.getByRole("button", { name: `${fitting} تركب عليها` })).toBeTruthy();
    // With the first of them in it, and the question again once the plate is empty.
    expect(page.querySelectorAll(".lv-peek img")).toHaveLength(fitting);
    fireEvent.change(plate(), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "شنو يركب عليها؟" })).toBeTruthy();
  });

  it("shows another car's answer from its start, with the parts made for it in view", () => {
    drive("هيونداي توسان", "2020");
    const page = draw(car_picker, {});
    const row = page.querySelector("[data-car-found] ul") as HTMLElement;
    row.scrollLeft = -300;
    fireEvent.change(plate(), { target: { value: "كيا سبورتج" } });
    expect(page.querySelector("[data-car-found] ul")).toBe(row);
    expect(row.scrollLeft).toBe(0);
    expect(row.firstElementChild?.textContent).toContain("دعاسات");
  });

  it("leaves the edge of a third part in view on every phone, so the row is seen to go on", () => {
    drive("كيا سبورتج");
    const page = draw(car_picker, {});
    for (const card of page.querySelectorAll("[data-car-found] li")) {
      const share = Number(/(?:^| )w-\[(\d+)vw\]/.exec(card.className)?.[1]) / 100;
      for (const phone of [320, 360, 390, 412, 430]) {
        const third = phone - 16 - 2 * (share * phone + 10);
        expect(third).toBeGreaterThan(12);
        expect(third).toBeLessThan((share * phone) / 2);
      }
    }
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
    // The button says where it leads: the chat, or the search of a shop without a number.
    expect(page.querySelector('a[href^="https://wa.me/"]')?.textContent).toBe("اسألنا على واتساب");
    expect(page.querySelector('a[href^="/search"]')?.getAttribute("href")).toBe(`/search?q=${encodeURIComponent("كيا سبورتج")}`);
    cleanup();
    const quiet = draw(car_picker, { products: [SPRAY], tenant: noNumber });
    const search = quiet.querySelectorAll('a[href^="/search"]');
    expect([...search].map((a) => a.textContent)).toEqual(["دوّر بالمتجر"]);
  });
});

describe("the shelf under the opening", () => {
  const names = (box: Element | null) => [...(box?.querySelectorAll("article h3") ?? [])].map((h) => h.textContent);
  /** The opening with a shelf of the shop's first products under it. */
  const page = (limit: number, over: Partial<SectionRenderContext> = {}, see_all = false) => {
    const products = [BULBS, SPRAY, HOLDER, MATS].map((p, i) => ({ ...p, created_at: `2026-12-0${9 - i}T00:00:00Z` }));
    const ctx = { tenant: fixtureTenant, products, categories: [], runtime: { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") }, ...over } as unknown as SectionRenderContext;
    const shelf = { ...product_grid.defaultProps, look_id: "t2_livery", query: { sort: "newest" as const, limit }, ...(see_all ? { see_all_href: "/products", see_all_label_i18n: { ar: "شوف الكل" } } : {}) };
    const { container } = render(
      <StoreBaseProvider base="">
        {createElement(car_picker.render, { props: car_picker.defaultProps, ctx })}
        <div data-section-type="product_grid">{createElement(product_grid.render, { props: shelf, ctx })}</div>
      </StoreBaseProvider>,
    );
    return { answer: () => container.querySelector("[data-car-found]"), shelf: () => container.querySelector('[data-section-type="product_grid"]') };
  };
  const write = (name: string) => fireEvent.change(screen.getByLabelText("سيارتك"), { target: { value: name } });

  it("keeps the shop's order while no car is written", () => {
    const { answer, shelf } = page(4);
    expect(answer()).toBeNull();
    expect(names(shelf())).toEqual(["لايتات", "رشاش", "حامل موبايل", "دعاسات"]);
  });

  it("hands the parts that fit to the wall under the plate, its own first, and keeps the others", () => {
    const { answer, shelf } = page(4);
    write("كيا سبورتج");
    expect(answer()?.querySelector("h2")?.textContent).toBe("يركب على كيا سبورتج");
    expect(names(answer())).toEqual(["دعاسات", "حامل موبايل"]);
    expect(names(shelf())).toEqual(["لايتات", "رشاش"]);
    // One wall instead of the row, laid as the shelf is, with the way to the shop's chat under it.
    expect(answer()?.querySelector("ul")).toBeNull();
    expect(answer()?.querySelector(".lv-wall")?.className).toBe(shelf()?.querySelector(".lv-wall")?.className);
    expect(chatText(answer() as Element)).toContain("سيارتي كيا سبورتج");
    // Another car is another answer, and no car gives them all back.
    write("تويوتا كورولا");
    expect(names(answer())).toEqual(["لايتات", "حامل موبايل"]);
    write("");
    expect(answer()).toBeNull();
    expect(names(shelf())).toEqual(["لايتات", "رشاش", "حامل موبايل", "دعاسات"]);
  });

  it("only puts them first when the shop has more of them than the shelf shows", () => {
    const { answer, shelf } = page(3);
    write("كيا سبورتج");
    expect([...(answer()?.querySelectorAll("ul li") ?? [])].map((li) => li.textContent)).toHaveLength(3);
    expect(names(answer())).toEqual([]);
    expect(names(shelf())).toEqual(["حامل موبايل", "لايتات", "رشاش"]);
  });

  it("leaves the page when all of it fits, but for its way to the rest of the shop", () => {
    const rules = LIVERY_PARTS.split("\n").filter((line) => line.includes(".lv-wall:empty")).flatMap((line) => line.replace(/\{.*/, "").split(/,(?=\[)/));
    const gone = (shelf: Element | null) => rules.filter((rule) => shelf?.parentElement?.querySelector(rule)).map((rule) => (rule.endsWith(".lv-head") ? "heading" : "all"));
    const fitting = { products: [HOLDER, MATS] };
    const alone = page(4, fitting);
    expect(gone(alone.shelf())).toEqual([]);
    write("كيا سبورتج");
    expect(names(alone.answer())).toEqual(["دعاسات", "حامل موبايل"]);
    expect(gone(alone.shelf())).toContain("all");
    cleanup();
    window.localStorage.clear();
    const more = page(4, { ...fitting, products_partial: true }, true);
    write("كيا سبورتج");
    expect(gone(more.shelf())).toEqual(["heading"]);
  });
});

describe("a card", () => {
  const grid = () => draw(product_grid, {}, { look_id: "t2_livery" });
  const card = (page: Element, name: string) => [...page.querySelectorAll("article")].find((a) => a.textContent?.includes(name));

  const mark = (page: Element, name: string) => card(page, name)?.querySelector("[data-fits-my-car]");

  it("says it fits, on every part that does: that car's own and those for all cars", async () => {
    drive("كيا سبورتج", "2020");
    const page = grid();
    await waitFor(() => expect(mark(page, "دعاسات")?.textContent).toContain("يركب على سيارتك"));
    expect(mark(page, "حامل موبايل")?.textContent).toContain("يركب على سيارتك");
    // Another car's part, and one with no cars written on it, say nothing.
    for (const other of ["لايتات", "رشاش"]) expect(mark(page, other)).toBeNull();
  });

  it("names the years it fits while the shopper's own is not known", async () => {
    drive("كيا سبورتج");
    const page = grid();
    await waitFor(() => expect(mark(page, "دعاسات")?.querySelector("bdi")?.textContent).toBe("2016-2022"));
    expect(mark(page, "حامل موبايل")?.querySelector("bdi")).toBeNull();
    cleanup();
    drive("هيونداي توسان");
    const other = grid();
    await waitFor(() => expect(mark(other, "دعاسات")?.querySelector("bdi")?.textContent).toBe("من 2018"));
  });

  it("marks nothing before a car is written", () => {
    expect(grid().querySelector("[data-fits-my-car]")).toBeNull();
  });

  it("asks for the details only for a look whose card reads them", () => {
    const need = product_grid.needsProductAttributes as (raw: unknown) => boolean;
    expect(need({ look_id: "t2_livery" })).toBe(true);
    expect(need({ look_id: "t2_nightdesk" })).toBe(false);
    expect(need({ card_style: "catalog", key_spec_attribute: "ram" })).toBe(true);
    expect(need({})).toBe(false);
  });
});
