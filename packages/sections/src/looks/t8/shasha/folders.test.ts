import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { foldersOf } from "./folders";
import laptopOpen from "./laptop_open";

const FOLDERS = laptopOpen.defaultProps.folders;

function shop(names: string[], categories: Record<string, string[]> = {}, prices: Record<string, number> = {}): SectionRenderContext {
  return {
    products: names.map((name) => ({ id: name, slug: name, name, price: prices[name] ?? 900_000, image_url: `/${name}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product),
    categories: Object.keys(categories).map((name) => ({ id: name, slug: name, name })),
    category_product_ids: categories,
    runtime: { locale: "ar" },
  } as unknown as SectionRenderContext;
}
const read = (ctx: SectionRenderContext, folders = FOLDERS) => foldersOf(folders, ctx).map((f) => [f.label, f.products.map((p) => p.name)]);

describe("the folders on the desktop", () => {
  it("are filled by what the laptops are called", () => {
    const folders = foldersOf(FOLDERS, shop(["ThinkPad T14", "لابتوب ألعاب RTX 4060", "MacBook Air", "لابتوب للطلاب"]));
    expect(Object.fromEntries(folders.map((f) => [f.kind, f.products.map((p) => p.name)]))).toEqual({
      study: ["لابتوب للطلاب"],
      work: ["ThinkPad T14"],
      design: ["MacBook Air"],
      games: ["لابتوب ألعاب RTX 4060"],
    });
  });

  it("a word inside another word is not that word", () => {
    const names = ["ساعة Women", "مشغل اقراص DVD", "كارت كاش", "ماوس بتصميم مريح", "ThinkPad T14", "RTX4060"];
    expect(read(shop(names))).toEqual([
      ["شغل", ["ThinkPad T14"]],
      ["ألعاب", ["RTX4060"]],
    ]);
  });

  it("the laptops come first, what goes with them after", () => {
    const names = ["ماوس كيمنك", "لابتوب كيمنك", "كرسي كيمنك", "Asus ROG", "MacBook Air"];
    const games = read(shop(names, {}, { "ماوس كيمنك": 25_000, "كرسي كيمنك": 200_000 })).find(([label]) => label === "ألعاب");
    expect(games?.[1]).toEqual(["لابتوب كيمنك", "Asus ROG", "ماوس كيمنك", "كرسي كيمنك"]);
  });

  it("one that got another name holds what is called that", () => {
    const own = [
      { ...FOLDERS[0], label_i18n: { ar: "تابلت", en: "Study", ku: "خوێندن" } },
      { kind: "other" as const, label_i18n: { ar: "طابعات" }, product_ids: [] },
      // Just added: it has no name yet.
      { ...FOLDERS[1], label_i18n: {} },
    ];
    expect(read(shop(["لابتوب للطلاب", "تابلت سامسونج", "ThinkPad T14", "طابعة HP"]), own)).toEqual([
      ["تابلت", ["تابلت سامسونج"]],
      ["طابعات", ["طابعة HP"]],
    ]);
  });

  it("an empty one is not on it", () => {
    expect(foldersOf(FOLDERS, shop(["ThinkPad T14", "MacBook Air", "شاحن"])).map((f) => f.kind)).toEqual(["work", "design"]);
  });

  it("a shop whose names say none of this gets its own categories", () => {
    expect(read(shop(["راوتر", "كيبل", "ماوس"], { شبكات: ["راوتر", "كيبل"], ملحقات: ["ماوس"], فارغ: [] }))).toEqual([
      ["شبكات", ["راوتر", "كيبل"]],
      ["ملحقات", ["ماوس"]],
    ]);
  });

  it("without categories everything is in one, and an empty shop has none", () => {
    expect(read(shop(["راوتر", "ماوس"]))).toEqual([["كل المنتجات", ["راوتر", "ماوس"]]]);
    expect(read(shop([]))).toEqual([]);
  });

  it("the shop's own picks go into a folder whatever they are called", () => {
    const own = FOLDERS.map((f) => ({ ...f, product_ids: f.kind === "study" ? ["ماوس"] : f.kind === "work" ? ["راوتر"] : [] }));
    expect(read(shop(["راوتر", "ماوس"]), own).map(([, products]) => products[0])).toEqual(expect.arrayContaining(["ماوس", "راوتر"]));
  });
});
