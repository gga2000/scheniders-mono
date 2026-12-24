import { describe, expect, it } from "vitest";
import { sceneFor } from "../shell/scene";
import { WORLDS } from "./worlds";

const worldOf = (...names: string[]) => sceneFor(names, WORLDS)?.image_url.match(/world-(\w+)\./)?.[1] ?? null;

describe("a category's paper world", () => {
  it("follows the category's name in any language", () => {
    expect(worldOf("دفاتر")).toBe("dunes");
    expect(worldOf("Pens & pencils")).toBe("forest");
    expect(worldOf("شغل يدوي")).toBe("marsh");
    expect(worldOf("دیاری")).toBe("garden");
  });
  it("does not guess for a name it does not know", () => {
    expect(worldOf("إلكترونيات")).toBeNull();
  });
});
