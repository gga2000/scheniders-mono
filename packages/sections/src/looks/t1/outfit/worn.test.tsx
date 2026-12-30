// @vitest-environment jsdom
// What somebody is buying, worn: which pieces make an outfit, how they hang
// under each other, and what stands there when a shop took its own photos.

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { BoughtPhotos } from "../../../helpers/bought-photos";
import { dress } from "./worn";
import { Worn } from "./worn.client";

const ours = (n: number) => `/example-products/looks/t1_outfit/p${n}.webp`;
const [SHIRT, KNIT, JEANS, SHOES] = [1, 2, 5, 9].map(ours);
const OWN = [1, 2, 3, 4, 5, 6].map((n) => `https://cdn.example.com/${n}.jpg`);

const places = (photos: string[]) => dress(photos)?.outfits.map((pieces) => pieces.map((piece) => piece.place));

afterEach(cleanup);

describe("an outfit", () => {
  it("hangs from the shoulders to the floor, however it was picked", () => {
    const worn = dress([SHOES, JEANS, SHIRT]);
    expect(worn?.outfits).toHaveLength(1);
    const [top, bottom, shoes] = worn?.outfits[0] ?? [];
    expect([top.photo, bottom.photo, shoes.photo]).toEqual([SHIRT, JEANS, SHOES]);
    expect(top.at).toBeLessThan(bottom.at);
    expect(bottom.at).toBeLessThan(shoes.at);
    // Each piece begins before the one over it ends, and the shoes end the figure.
    expect(bottom.at).toBeLessThan(top.at + top.size);
    expect(shoes.at).toBeLessThan(bottom.at + bottom.size);
    expect(worn?.high).toBeGreaterThan(shoes.at);
  });

  it("is only as tall as what is in it", () => {
    const heights = [[SHOES], [SHIRT], [SHIRT, SHOES], [SHIRT, JEANS, SHOES]].map((photos) => dress(photos)?.high ?? 0);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(dress([JEANS])?.outfits[0]?.[0]?.at).toBe(0);
  });

  it("gets a second one beside it for a second shirt", () => {
    expect(places([SHIRT, JEANS, KNIT, SHOES])).toEqual([[0, 1, 2], [0]]);
  });

  it("is made of cut-out photos only", () => {
    expect(dress([])).toBeNull();
    expect(dress([SHIRT, OWN[0]])).toBeNull();
  });
});

describe("the picture beside the list", () => {
  const draw = (photos: string[]) => render(<BoughtPhotos value={photos}><Worn /></BoughtPhotos>).container.querySelector<HTMLElement>("[data-worn]");

  it("shows the figure, one for each outfit, and names nothing twice", () => {
    const worn = draw([SHIRT, KNIT, JEANS]);
    expect(worn?.dataset).toMatchObject({ worn: "figure", count: "2", tall: "true" });
    expect(worn?.querySelectorAll("img")).toHaveLength(3);
    expect(worn?.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows a shop's own photos side by side, five at most", () => {
    for (const [photos, shown] of [[OWN.slice(0, 1), "1"], [OWN, "5"], [[SHIRT, OWN[0]], "2"]] as const) {
      const worn = draw([...photos]);
      expect(worn?.dataset).toMatchObject({ worn: "prints", count: shown });
      expect(worn?.querySelectorAll("img")).toHaveLength(Number(shown));
      cleanup();
    }
  });

  it("leaves the wall empty when nothing has a photo", () => {
    expect(draw([])).toBeNull();
  });
});
