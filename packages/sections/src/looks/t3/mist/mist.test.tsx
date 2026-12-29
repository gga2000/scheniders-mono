// Mist reads a shop's own words: which materials float in the bottle, what
// the notes are, how a scale is counted. A shop writes little, or writes it
// its own way, and nothing may be made up for it.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { resolveProductAttributes, type PageId } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import type { Scene } from "../product_stage";
import { StageGallery } from "../product_stage.client";
import { SCENT_DEFS, SCENT_VALUES } from "../../../_pdp-scent-fixtures";
import { dropsOf } from "./drops";
import { blockWidth, emWidth, shorten, sizeFor } from "./letters";
import { fillBottle } from "./perfume_bottle";
import perfumeStory, { factsOf } from "./perfume_story";
import scentMoments, { momentsOf } from "./scent_moments";
import sunnyBand from "./sunny_band";

const perfume = (name: string, description = "", more: Partial<Product> = {}) =>
  ({ id: name, slug: name, name, description, price: 10_000, image_url: "/p.webp", stock_quantity: 5, reserved_quantity: 0, ...more }) as unknown as Product;

const ctx = (products: Product[], more: object = {}, page_id: PageId = "home") =>
  ({ tenant: { id: "t1", slug: "shop", name: "متجر", business_name: "متجر" }, products, categories: [], runtime: { locale: "ar", page_id }, ...more }) as unknown as SectionRenderContext;

const names = (p: Product) => dropsOf(p, "ar").map((d) => d.label);
const withNotes = perfume("عطر", "", { attributes: resolveProductAttributes([...SCENT_DEFS], [...SCENT_VALUES]) });

describe("the materials a product names", () => {
  it("finds them in the name and the text, joined words too", () => {
    expect(names(perfume("ليلة", "يبدي بالزعفران وينتهي بالعود والعنبر"))).toEqual(["عود", "عنبر", "زعفران"]);
  });

  it("knows leather from skin", () => {
    expect(names(perfume("ليلة", "ناعم على الجلد وينفع للبشرة"))).toEqual([]);
    expect(names(perfume("ليلة", "زعفران، جلد، وعود."))).toEqual(["عود", "زعفران", "جلد"]);
  });
});

describe("a name of any length", () => {
  const long = "عطر ليالي بغداد الذهبية الفاخر للرجال والنساء";

  it("knows how wide a block of so many lines must be", () => {
    expect(blockWidth("عود بغداد", 1)).toBeCloseTo(emWidth("عود بغداد"));
    expect(blockWidth("عود بغداد", 2)).toBeCloseTo(Math.max(emWidth("عود"), emWidth("بغداد")));
    // More lines never need a wider block, and a word is never broken.
    const widths = [1, 2, 3, 7, 9].map((lines) => blockWidth(long, lines));
    expect(widths).toEqual([...widths].sort((a, b) => b - a));
    expect(widths.at(-1)).toBeCloseTo(Math.max(...long.split(" ").map(emWidth)));
  });

  it("stays whole while its lines hold it, and loses whole words from its end when they cannot", () => {
    expect(shorten(long, 3, 9)).toBe(long);
    const cut = shorten(`${long} - ${long}`, 3, 9);
    expect(cut).toMatch(/^عطر ليالي بغداد .+[^\s-]…$/);
    expect(blockWidth(cut, 3)).toBeLessThanOrEqual(9);
    expect(long.split(" ")).toContain(cut.slice(0, -1).split(" ").at(-1));
  });

  it("gives the browser a size to work out, for a shop with no name too", () => {
    expect(sizeFor("", 1, "56vw", 1, 2)).toBe("clamp(1rem,56vw/1.05,2rem)");
  });
});

describe("the bottle on the home page", () => {
  const shop = [perfume("عود", "عود وورد"), perfume("ورد", "ورد ومسك"), perfume("مسك", "مسك وعنبر وورد")];

  it("floats the drops most perfumes share first, and each leads somewhere", () => {
    const { drops, products } = fillBottle({ product_ids: [], show_drops: true }, ctx(shop));
    expect(drops.map((d) => d.label)).toEqual(["ورد", "مسك", "عود", "عنبر"]);
    for (const d of drops) expect(products.some((p) => p.drops.includes(d.id))).toBe(true);
  });

  it("stays clear when there is nothing to choose between", () => {
    expect(fillBottle({ product_ids: [], show_drops: true }, ctx([perfume("هدية"), perfume("عود")])).drops).toEqual([]);
    expect(fillBottle({ product_ids: [], show_drops: false }, ctx(shop)).drops).toEqual([]);
  });
});

describe("inside the bottle", () => {
  it("shows the merchant's notes in their own words, first smelled first", () => {
    const moments = momentsOf(withNotes, scentMoments.defaultProps, "ar");
    expect(moments.map((m) => m.label)).toEqual(["أول بخّة", "بعد شوية", "واللي يبقى"]);
    expect(moments.every((m) => m.drops.length > 0 && m.drops.every((d) => d.word && d.image))).toBe(true);
  });

  it("falls back to the materials in the text, and to nothing", () => {
    expect(momentsOf(perfume("ليلة", "عود وعنبر"), scentMoments.defaultProps, "ar").flatMap((m) => m.drops.map((d) => d.word))).toEqual(["عود", "عنبر"]);
    const draw = (product: Product) => renderToStaticMarkup(scentMoments.render({ props: scentMoments.defaultProps, ctx: ctx([], { product }, "product") } as never));
    expect(draw(perfume("ليلة", "عود"))).toBe("");
  });
});

describe("the words about it", () => {
  it("counts a scale in as many drops as it has points", () => {
    const longevity = factsOf(withNotes, "ar").scales[0];
    expect(longevity).toMatchObject({ name: "الثبات", of: 5 });
    expect(longevity.said).toBe(`${longevity.full} من 5`);
  });

  it("draws nothing for a product with nothing written", () => {
    expect(renderToStaticMarkup(perfumeStory.render({ props: perfumeStory.defaultProps, ctx: ctx([], { product: perfume("ليلة") }, "product") } as never))).toBe("");
  });
});

describe("the product page's print", () => {
  const gallery = (scene: Scene, photos: string[]) =>
    renderToStaticMarkup(<StageGallery productId="p" name="ليلة" photos={photos} clip={undefined} variantPhotos={{}} scene={scene} locale="ar" />);

  it("stays without a photo, so the words under it never lie on the dark wall", () => {
    expect(gallery("sunlit", ["/p.webp"])).toContain("p.webp");
    expect(gallery("sunlit", [])).toMatch(/aspect-\[4\/5\][\s\S]*>ل</);
    // The other scenes have no wall behind the words.
    expect(gallery("sky", [])).toBe("");
  });
});

describe("the sunny photo", () => {
  const draw = (page: PageId, props = {}) => renderToStaticMarkup(sunnyBand.render({ props, ctx: ctx([], {}, page) } as never));

  it("is the bag, the wall or the parcel, and an empty bottle only where a cart can be empty", () => {
    expect(draw("cart")).toMatch(/bag\.webp[\s\S]*empty\.webp/);
    expect(draw("checkout")).toMatch(/shadow\.webp[\s\S]*empty\.webp/);
    for (const page of ["checkout_success", "track"] as const) {
      expect(draw(page)).toContain("gift.webp");
      expect(draw(page)).not.toContain("empty.webp");
    }
  });

  it("gives way to the merchant's own photo", () => {
    expect(draw("track", { image_url: "/mine.webp" })).toContain("mine.webp");
    expect(draw("track", { image_url: "/mine.webp" })).not.toContain("gift.webp");
  });
});
