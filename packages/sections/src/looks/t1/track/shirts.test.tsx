// @vitest-environment jsdom
// Which numbers the player can wear, what stands under each of them, and that
// one tap adds the piece in the size he wears.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useCart } from "../../../helpers/cart-store";
import { StoreBaseProvider } from "../../../helpers/store-context";
import type { Category, Product, ProductVariant } from "../../../types";
import shirt_number from "./shirt_number";
import { teamOf } from "./shirts";
import { endsKind } from "./size-family";

const inSize = (label: string, stock = 5, more: Partial<ProductVariant> & { colour?: string } = {}): ProductVariant => ({
  id: `${more.colour ?? ""}${label}`,
  name: label,
  price: 25_000,
  stock_quantity: stock,
  reserved_quantity: 0,
  option_values: { ...(more.colour ? { اللون: more.colour } : {}), المقاس: label },
  ...more,
});
const goods = (id: string, variants: ProductVariant[] = [], more: Partial<Product> = {}): Product => ({
  id,
  name: id,
  slug: id,
  price: 25_000,
  stock_quantity: 5,
  reserved_quantity: 0,
  is_archived: false,
  image_url: `/${id}.webp`,
  variants: variants.map((v) => ({ ...v, id: `${id}-${v.id}` })),
  ...more,
});
const category = (id: string, name: string) => ({ id, slug: id, name }) as unknown as Category;
const labels = (products: Product[], categories: Category[] = [], members?: Record<string, string[]>) => teamOf(products, categories, members)?.shirts.map((s) => s.label);

describe("the numbers he can wear", () => {
  it("stand apart where another kind of goods begins", () => {
    const row = ["8", "9", "10", "40", "41", "S", "M", "XL"];
    expect(row.filter((label, i) => endsKind(label, row[i + 1]))).toEqual(["10", "41"]);
    const waists = ["28", "30", "32", "34"];
    expect(waists.some((label, i) => endsKind(label, waists[i + 1]))).toBe(false);
  });

  it("numbers up the scale come first, then letters from small to large", () => {
    const boot = goods("boot", ["43", "9.5", "40"].map((l) => inSize(l)));
    const shirt = goods("shirt", ["XXL", "S", "L", "M"].map((l) => inSize(l)));
    expect(labels([shirt, boot])).toEqual(["9.5", "40", "43", "S", "M", "L", "XXL"]);
  });

  it("a size that cannot be bought today is no number, and two spellings are one", () => {
    const shirt = goods("shirt", [inSize("M"), inSize("L", 0), inSize("XL")]);
    const jacket = goods("jacket", [inSize("xl"), inSize("m")]);
    const team = teamOf([shirt, jacket], []);
    expect(team?.shirts.map((s) => [s.label, s.kits.length])).toEqual([["M", 2], ["XL", 2]]);
    expect(team?.shirts[1].kits.map((k) => k.size)).toEqual(["XL", "xl"]);
  });

  it("he begins in the number with the most to buy, in the middle of the scale", () => {
    const all = ["S", "M", "L"].map((l) => inSize(l));
    expect(teamOf([goods("a", all), goods("b", all)], [])?.first).toBe(1);
    expect(teamOf([goods("a", all), goods("b", [all[2]])], [])?.first).toBe(2);
  });

  it("each piece stands there at the price of that size, and is sent once", () => {
    const team = teamOf([goods("shoe", [inSize("42"), inSize("46", 5, { price: 30_000 })])], []);
    expect(team?.shirts.map((s) => s.kits[0].price)).toEqual([25_000, 30_000]);
    expect(team?.pieces).toHaveLength(1);
  });

  it("twelve pieces for a number at most, and it says when there are more", () => {
    const many = Array.from({ length: 14 }, (_, i) => goods(`p${i}`, [inSize("M"), ...(i === 0 ? [inSize("L")] : [])]));
    expect(teamOf(many, [])?.shirts.map((s) => [s.label, s.kits.length, s.more])).toEqual([["M", 12, true], ["L", 1, false]]);
  });

  it("without sizes he plays by department, and with one of anything not at all", () => {
    const bare = [goods("ball"), goods("bag")];
    const rooms = [category("balls", "طوب"), category("bags", "جنط"), category("empty", "فارغة")];
    expect(labels(bare, rooms, { balls: ["ball"], bags: ["bag"] })).toEqual(["طوب", "جنط"]);
    expect(labels(bare, rooms, { balls: ["ball", "bag"] })).toBeUndefined();
    expect(labels([goods("cap", [inSize("M")])])).toBeUndefined();
    expect(labels([])).toBeUndefined();
  });
});

describe("shirt_number", () => {
  const runtime = { page_id: "home" as const, breakpoint: "mobile" as const, locale: "ar" as const, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") };
  // Another shop each time: a size is remembered per shop.
  let shop = 0;
  const open = (products: Product[], categories: Category[] = [], members?: Record<string, string[]>) =>
    render(
      <StoreBaseProvider base="">
        {shirt_number.render({
          props: shirt_number.defaultProps,
          ctx: { tenant: { id: `shop-${++shop}`, business_name: "گول", store_config: {} } as never, runtime, products, categories, category_product_ids: members },
        })}
      </StoreBaseProvider>,
    );
  const wear = (number: string) => fireEvent.click(within(screen.getByRole("group", { name: "اختار قياسك" })).getByRole("button", { name: number }));
  const names = () => screen.queryAllByRole("listitem").map((li) => li.querySelector(".t1k-mine-name")?.textContent);

  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    HTMLElement.prototype.scrollTo = () => {};
    HTMLElement.prototype.scrollIntoView = () => {};
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.open = false;
    };
    useCart.setState({ items: [] });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const shoe = goods("shoe", [inSize("41"), inSize("42"), inSize("43", 5, { price: 30_000 })]);
  const shirt = goods("shirt", [inSize("M", 5, { colour: "أزرق" }), inSize("M", 5, { colour: "أبيض" }), inSize("L", 5, { colour: "أزرق" })]);

  it("another number shows what is in stock in it, and one tap adds that size", () => {
    open([shoe, shirt]);
    wear("43");
    expect(screen.getByRole("status").textContent).toContain("43");
    expect(names()).toEqual(["shoe"]);
    fireEvent.click(screen.getByRole("button", { name: /shoe/ }));
    expect(useCart.getState().items).toMatchObject([{ product_id: "shoe", variant_id: "shoe-43", price: 30_000, quantity: 1 }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks only for what the number does not say", () => {
    open([shoe, shirt]);
    wear("M");
    fireEvent.click(screen.getByRole("button", { name: /shirt/ }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByRole("button", { name: "M" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(sheet).getByRole("button", { name: "أبيض" }));
    expect(useCart.getState().items).toMatchObject([{ product_id: "shirt", variant_id: "shirt-أبيضM" }]);
  });

  it("a shop without sizes gets a title that is true of departments", () => {
    open([goods("ball"), goods("bag")], [category("balls", "طوب"), category("bags", "جنط")], { balls: ["ball"], bags: ["bag"] });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("مركزك");
    fireEvent.click(screen.getByRole("button", { name: "جنط" }));
    expect(names()).toEqual(["bag"]);
  });
});
