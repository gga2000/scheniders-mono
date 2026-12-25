import { describe, expect, it } from "vitest";
import { sceneFor } from "../shell/scene";
import { shopWith } from "../shell/test-shop";
import { aislesOf } from "./aisles";
import marketAisles from "./market-aisles";

const { scenes } = marketAisles.defaultProps;
const photoOf = (...names: string[]) => sceneFor(names, scenes)?.image_url.match(/aisle-(\w+)\./)?.[1] ?? null;

describe("an aisle's photo", () => {
  it("follows the category's name in any language", () => {
    expect(photoOf("خضرة وفواكه")).toBe("fresh");
    expect(photoOf("خضروات طازجة")).toBe("fresh");
    expect(photoOf("Dairy & eggs")).toBe("dairy");
    expect(photoOf("خبز ومعجنات", "Bakery")).toBe("bread");
    expect(photoOf("منظفات")).toBe("cleaning");
    expect(photoOf("مواد غذائية")).toBe("pantry");
  });
  it("stays away from a category it does not show", () => {
    expect(photoOf("لحوم ودجاج")).toBeNull();
    expect(photoOf("Baby")).toBeNull();
  });
});

describe("the aisles of a shop", () => {
  const aisles = (...names: string[]) => aislesOf(shopWith(names), scenes, { most: 12, perAisle: 6 });

  it("shows a photo once; the next aisle that asks for it is a wall of another colour", () => {
    const [first, second] = aisles("خضروات", "فواكه");
    expect(first.scene).not.toBeNull();
    expect(first.wall).toBe(first.scene);
    expect(second.scene).toBeNull();
    expect(second.wall?.tone).toBeDefined();
    expect(second.wall?.tone).not.toBe(first.wall?.tone);
  });
  it("has none while no product is in a category: the page's grid shows them already", () => {
    const shop = shopWith(["خضروات"]);
    expect(aislesOf({ ...shop, categories: [] }, scenes, { most: 12, perAisle: 6 })).toEqual([]);
  });
  it("leaves the wall to the look once every colour is taken", () => {
    const all = aisles(...Array.from({ length: scenes.length + 1 }, (_, i) => `رف ${i}`));
    expect(all.at(-1)?.wall).toBeNull();
    expect(new Set(all.slice(0, -1).map((aisle) => aisle.wall?.tone)).size).toBe(scenes.length);
  });
});
