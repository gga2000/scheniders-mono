import { describe, expect, it } from "vitest";
import { sceneFor } from "../shell/scene";
import { shopWith } from "../shell/test-shop";
import { WORLDS, worldsOf } from "./worlds";

const worldOf = (...names: string[]) => sceneFor(names, WORLDS)?.image_url.match(/(\w+)\.webp$/)?.[1] ?? null;

describe("a category's paper world", () => {
  it("follows the category's name in any language", () => {
    expect(worldOf("دفاتر")).toBe("dunes");
    expect(worldOf("Pens & pencils")).toBe("forest");
    expect(worldOf("شغل يدوي")).toBe("marsh");
    expect(worldOf("دیاری")).toBe("garden");
    expect(worldOf("روايات وكتب")).toBe("city");
  });
  it("does not guess for a name it does not know", () => {
    expect(worldOf("إلكترونيات")).toBeNull();
  });
});

describe("the pages of worlds", () => {
  const worlds = (...names: string[]) => worldsOf(shopWith(names), WORLDS, { most: 12, perPage: 4 }).map((world) => world.scene);

  it("gives every category a world of its own while there are enough", () => {
    const four = worlds("دفاتر", "كتب", "إلكترونيات", "هدايا");
    expect(new Set(four).size).toBe(4);
    expect(four[0]).toBe(WORLDS[0]);
    expect(four[3]).toBe(WORLDS[3]);
  });
  it("never turns to the same world twice in a row", () => {
    for (const names of [
      ["إلكترونيات", "ألعاب", "حقائب", "ساعات", "عطور", "أحذية", "ملابس"],
      ["ألعاب", "حقائب", "ساعات", "عطور", "أحذية", "دفاتر", "أقلام"],
    ]) {
      const all = worlds(...names);
      expect(all).toHaveLength(names.length);
      all.forEach((scene, i) => {
        expect(scene).not.toBeNull();
        if (i > 0) expect(scene).not.toBe(all[i - 1]);
      });
    }
  });
});
