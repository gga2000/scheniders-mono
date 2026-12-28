// @vitest-environment jsdom
// The dark readout on a product's own page: which numbers it says, and what is
// left for the list further down.

import type { ComponentType } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { ResolvedProductAttribute } from "@scheniders/shared";
import { StoreBaseProvider } from "../../../helpers/store-context";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import type { Spec } from "../kit";
import product_facts from "../product_facts";
import { forReadout } from "./readout";
import { barWidths } from "./rivals";
import spec_bar from "./spec_bar";
import spec_compare from "./spec_compare";

const detail = (label: string, value: number, unit: string): ResolvedProductAttribute =>
  ({ kind: "range", value, def: { id: label, key: label, name_i18n: { ar: label }, unit_i18n: { ar: unit }, range_min: 0, range_max: 9999 } }) as unknown as ResolvedProductAttribute;
const SCREEN = detail("الشاشة", 6.7, "إنج");
const MEMORY = detail("الذاكرة", 256, "GB");
const BATTERY = detail("البطارية", 5000, "mAh");
const WEIGHT = detail("الوزن", 195, "غرام");
const POWER = detail("الشحن", 45, "واط");

const phone = (id: string, attributes: ResolvedProductAttribute[]): Product =>
  ({ id, slug: id, name: id, price: 25_000, image_url: `https://shop.example/${id}.jpg`, stock_quantity: 5, reserved_quantity: 0, category_id: "phones", attributes }) as unknown as Product;

function draw<P>(section: SectionDefinition<P>, attributes: ResolvedProductAttribute[], page: string[] = [], products: Product[] = []): HTMLElement {
  const Section = section.render as ComponentType<{ props: P; ctx: SectionRenderContext }>;
  const ctx = {
    tenant: { id: "t1", slug: "shop", business_name: "متجر" },
    product: phone("phone", attributes),
    products,
    categories: [{ id: "phones", name: "موبايلات", slug: "phones", image_url: null }],
    runtime: { page_id: "product", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z"), page_section_types: page },
  } as unknown as SectionRenderContext;
  return render(<StoreBaseProvider base=""><Section props={section.defaultProps} ctx={ctx} /></StoreBaseProvider>).container;
}
const labels = (el: HTMLElement) => [...el.querySelectorAll("dt")].map((d) => d.textContent);

afterEach(cleanup);

describe("the numbers under a product's photo", () => {
  const said = (...values: string[]) => forReadout(values.map((value, i) => ({ label: `${i}`, value }))).length;

  it("are the first three, or all four where four short ones are everything", () => {
    expect(said("6.7 إنج")).toBe(1);
    expect(said("6.7 إنج", "256 GB", "5000 mAh")).toBe(3);
    expect(said("6.7 إنج", "256 GB", "5000 mAh", "195 غرام")).toBe(4);
    expect(said("6.7 إنج", "256 GB", "5000 mAh", "195 غرام", "45 واط")).toBe(3);
    // A fourth that would break a line is left to the list.
    expect(said("سناب دراكون 8 الجيل الثالث", "256 GB", "5000 mAh", "195 غرام")).toBe(3);
  });

  it("stand there for a product with details, and for no other", () => {
    expect(labels(draw(spec_bar, [SCREEN, MEMORY]))).toEqual(["الشاشة", "الذاكرة"]);
    cleanup();
    expect(draw(spec_bar, []).innerHTML).toBe("");
  });

  it("start with those the shop put first, and the product's others fill the row", () => {
    const first = (...attribute_keys: string[]) => labels(draw({ ...spec_bar, defaultProps: { attribute_keys } }, [SCREEN, MEMORY, BATTERY, WEIGHT, POWER]));
    expect(first("البطارية", "الشاشة")).toEqual(["البطارية", "الشاشة", "الذاكرة"]);
    cleanup();
    expect(first("الكاميرا", "الوزن")).toEqual(["الوزن", "الشاشة", "الذاكرة"]);
  });

  it("are not said again further down, unless there is more to say", () => {
    const all = [SCREEN, MEMORY, BATTERY, WEIGHT];
    expect(draw(product_facts, all, ["spec_bar", "product_facts"]).textContent).toBe("");
    cleanup();
    expect(labels(draw(product_facts, [...all, POWER], ["spec_bar", "product_facts"]))).toHaveLength(5);
    cleanup();
    // The merchant took the readout away: the list is the only place left.
    expect(labels(draw(product_facts, all, ["product_facts"]))).toHaveLength(4);
  });
});

describe("the bars of a comparison", () => {
  const spec = (label: string, value: string): Spec => ({ key: label, label, value });

  it("run by the larger amount, for the facts of which more is more", () => {
    expect(barWidths(spec("البطارية", "5000 mAh"), spec("البطارية", "4000 mAh"))).toEqual([100, 80]);
    expect(barWidths(spec("المعالج", "سريع"), spec("المعالج", "أسرع"))).toBeNull();
    expect(barWidths(spec("البطارية", "5000 mAh"), undefined)).toBeNull();
  });

  it.each(["الوزن", "السُمك", "زمن الاستجابة", "وقت الشحن", "Weight", "Response time", "کێش"])("never praise the larger %s", (label) => {
    expect(barWidths(spec(label, "195 g"), spec(label, "188 g"))).toBeNull();
  });

  it("come before the facts that have none", () => {
    const [mine, other] = [[WEIGHT, SCREEN, BATTERY], [detail("الوزن", 188, "غرام"), detail("الشاشة", 6.1, "إنج"), detail("البطارية", 4000, "mAh")]];
    const page = draw(spec_compare, mine, [], [phone("phone", mine), phone("older", other)]);
    const order = ["الوزن", "الشاشة", "البطارية"].map((label) => page.textContent?.indexOf(label) ?? -1);
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(Math.min(...order)).toBe(order[1]);
    expect(Math.max(...order)).toBe(order[0]);
  });
});
