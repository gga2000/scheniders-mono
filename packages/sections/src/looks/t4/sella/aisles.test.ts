import { describe, expect, it } from "vitest";
import { sceneFor } from "../shell/scene";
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
  });
  it("stays away from a category it does not show", () => {
    expect(photoOf("لحوم ودجاج")).toBeNull();
    expect(photoOf("Baby")).toBeNull();
  });
});
