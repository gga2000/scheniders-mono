// @vitest-environment jsdom
//
// What the perfume look says about a shop has to be true of that shop: a
// buyer's words stand only while that buyer's review holds them, a ranking
// only where the shop has counted its orders, and the button under the home
// page's show sells the perfume that is in front of it.

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { drawInTestBrowser, show } from "../../_every-section";
import { plainProduct } from "../../_pdp-fixtures";
import type { AnySectionDefinition } from "../../_types";
import type { Product, ReviewSummaryItem } from "../../types";
import buyerWords from "./buyer_words";
import { stretch } from "./motion";
import { byRank, cropTo } from "./perfume";
import { quoteOf, realQuote } from "./quotes";
import { roomOf, type CardRoom } from "./room";
import scentShelf from "./scent_shelf";
import scentShow from "./scent_show";
import scentWall from "./scent_wall";
import { clockText, wholeNumbers } from "./words";

const perfume = (slug: string, over: Partial<Product> = {}): Product => ({ ...plainProduct, id: `id-${slug}`, slug, name: slug, price: 30_000, compare_at_price: null, ...over });
const room = (over: Partial<CardRoom> = {}): CardRoom => ({
  photo: "https://cdn.example.com/room.jpg",
  wall: ["#7147cc", "#7d52d7", "#865ddb"],
  floor: ["#8155db", "#895cde", "#8f62e0"],
  cap: 0.24,
  ends: 0.77,
  ...over,
});
const review = (author_name: string | null, body: string | null, rating = 5): ReviewSummaryItem => ({ id: `${author_name}-${body}`, rating, title: null, body, author_name, photo_urls: [], created_at: "2026-11-01T00:00:00Z" });

/** The section on a home page that sells these perfumes. */
const home = (section: unknown, props: object, products: Product[]) => {
  const definition = section as AnySectionDefinition;
  return show(definition, definition.schema.parse({ ...(definition.defaultProps as object), ...props }), { product: undefined, products });
};

drawInTestBrowser();

describe("a buyer's words", () => {
  const reviews = [review("ياسين", "مرتي شمته بية  تعال اريد منه\nاخوي شمه تعال جيبلي واحد", 4)];

  it("stand while that buyer's review holds them word for word, with the stars that buyer gave", () => {
    expect(realQuote({ author: "ياسين", text: "اخوي شمه تعال جيبلي واحد" }, reviews)).toEqual({ author: "ياسين", text: "اخوي شمه تعال جيبلي واحد", rating: 4 });
    // A part may be skipped, marked by dots.
    expect(realQuote({ author: "ياسين", text: "مرتي شمته بية ... جيبلي واحد" }, reviews)?.author).toBe("ياسين");
  });

  it("leave with a review that was edited or taken down, and are never put in another's mouth", () => {
    const quote = { author: "ياسين", text: "اخوي شمه تعال جيبلي واحد" };
    expect(realQuote(quote, [review("ياسين", "عطر زين")])).toBeNull();
    expect(realQuote(quote, [review("علي", "اخوي شمه تعال جيبلي واحد")])).toBeNull();
    expect(realQuote(quote, [])).toBeNull();
    expect(realQuote({ author: "ياسين", text: "..." }, reviews)).toBeNull();
  });

  it("need a name and words to make a card", () => {
    expect(quoteOf(review("ياسين", "  "))).toBeNull();
    expect(quoteOf(review(null, "عطر زين"))).toBeNull();
    expect(quoteOf(review(" ياسين ", " عطر زين "))).toEqual({ author: "ياسين", text: "عطر زين", rating: 5 });
  });

  it("fill the home page's row from the most reviewed perfume, and leave no empty part behind", async () => {
    const reviewed = perfume("wayfarer", { reviews: [...reviews, review("سيف", null)], review_count: 2, avg_rating: 4.5 });
    const page = await home(buyerWords, {}, [perfume("envoy"), reviewed]);
    expect(page.querySelectorAll(".rh-qc")).toHaveLength(1);
    expect(page.textContent).toContain("جيبلي واحد");
    expect((await home(buyerWords, {}, [perfume("envoy")])).childElementCount).toBe(0);
  });
});

describe("the opening show", () => {
  const products = [perfume("envoy"), perfume("fusion", { bestseller_rank: 1 }), perfume("bare")];
  const rooms = { envoy: room({ light: true }), fusion: room() };
  const shown = (page: Element) => {
    const bars = [...page.querySelectorAll<HTMLAnchorElement>("[data-rh-dk]")].filter((bar) => !bar.hidden);
    return { bar: bars.map((bar) => bar.getAttribute("href")), light: page.querySelector("[data-rh-show]")?.hasAttribute("data-light") };
  };

  it("opens on the most ordered perfume, and its button leads to that perfume's order form", async () => {
    const page = await home(scentShow, { rooms }, products);
    // A perfume with no room photo has nowhere to stand.
    expect(page.querySelectorAll("[data-rh-act]")).toHaveLength(2);
    expect(shown(page)).toEqual({ bar: [expect.stringMatching(/\/products\/fusion#direct-order$/)], light: false });
  });

  it("brings a perfume forward when its small photo is tapped, and the button with it", async () => {
    const page = await home(scentShow, { rooms }, products);
    const pick = [...page.querySelectorAll<HTMLElement>("[data-rh-pick]")].find((link) => link.getAttribute("aria-label") === "envoy");
    // The tap stays on the page; a second one opens the perfume.
    expect(fireEvent.click(pick!)).toBe(false);
    expect(shown(page)).toEqual({ bar: [expect.stringMatching(/\/products\/envoy#direct-order$/)], light: true });
    expect(pick?.getAttribute("aria-current")).toBe("true");
  });

  it("still opens the page of a shop that has no room photo", async () => {
    const page = await home(scentShow, {}, products);
    expect(page.querySelector("h1")?.textContent).toBe("اختار عطرك");
    expect(page.querySelector("a")?.getAttribute("href")).toMatch(/\/products$/);
  });
});

describe("the shelf and the wall", () => {
  it("rank only what the shop has counted, in its own order", async () => {
    const counted = [perfume("third", { bestseller_rank: 3 }), perfume("none"), perfume("first", { bestseller_rank: 1 })];
    const page = await home(scentShelf, { kind: "ranked" }, counted);
    expect([...page.querySelectorAll("a")].map((card) => card.getAttribute("aria-label"))).toEqual(["first", "third"]);
    expect((await home(scentShelf, { kind: "ranked" }, [perfume("none")])).childElementCount).toBe(0);
    expect(byRank(counted).map((p) => p.slug)).toEqual(["first", "third", "none"]);
  });

  it("narrow the wall to the discounted ones, and offer that only where there are some", async () => {
    await home(scentWall, {}, [perfume("full"), perfume("cheaper", { price: 30_000, compare_at_price: 40_000 })]);
    const wall = within(document.body);
    expect(wall.getAllByRole("link")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "خصم لحد 25%" }));
    expect(wall.getAllByRole("link").map((tile) => tile.getAttribute("aria-label"))).toEqual(["cheaper"]);
  });

  it("offer no filter where every perfume is alike", async () => {
    await home(scentWall, {}, [perfume("one"), perfume("two")]);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("fill a card with its room photo to the last pixel, whatever its shape", () => {
    for (const [w, h] of [[179, 244], [179, 496], [366, 244], [252, 396]] as const) {
      const { width, left, top } = cropTo(0.77, w, h, 60);
      expect(width - left).toBeGreaterThanOrEqual(w);
      expect((width * 16) / 9 - top).toBeGreaterThanOrEqual(h);
      expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
    }
  });

  it("find a perfume's room by its address, and by nothing it was not given", () => {
    const rooms = { envoy: room() };
    expect(roomOf(rooms, { id: "x", slug: "envoy" })).toBe(rooms.envoy);
    expect(roomOf(rooms, { id: "x", slug: "constructor" })).toBeNull();
  });
});

describe("small things that read wrong when they slip", () => {
  it("a phone number stays one word inside Arabic", () => {
    expect(wholeNumbers("من 0777 970 3832، رد علينا")).toBe("من 0777\u00a0970\u00a03832، رد علينا");
    expect(wholeNumbers("توصل خلال 24 ساعة")).toBe("توصل خلال 24 ساعة");
  });

  it("the clock counts twelve hours", () => {
    expect([450, 790, 1300, 0].map(clockText)).toEqual(["7:30", "1:10", "9:40", "12:00"]);
  });

  it("the road's line is as long as it is drawn", () => {
    expect(stretch({ x: 32, y: 0 }, { x: 32, y: 100 })).toBeCloseTo(100, 1);
    // What Chromium's getTotalLength() answers for the same two curves.
    expect(stretch({ x: 18, y: 0 }, { x: 46, y: 100 })).toBeCloseTo(105.31, 1);
    expect(stretch({ x: 32, y: 0 }, { x: 46, y: 60 }) + stretch({ x: 46, y: 60 }, { x: 18, y: 200 })).toBeCloseTo(206.13, 1);
  });
});
