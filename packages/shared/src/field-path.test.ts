import { describe, expect, it } from "vitest";
import { parseFieldPath, readAtPath, setAtPath } from "./field-path";

describe("parseFieldPath", () => {
  it.each([
    ["title_i18n", ["title_i18n"]],
    ["contact.title_i18n", ["contact", "title_i18n"]],
    ["items[3].label_i18n", ["items", 3, "label_i18n"]],
    ["items.3.label_i18n", ["items", 3, "label_i18n"]],
    ["columns[0].links[12].label_i18n", ["columns", 0, "links", 12, "label_i18n"]],
    ["", []],
  ])("%s", (path, keys) => {
    expect(parseFieldPath(path)).toEqual(keys);
  });
});

describe("readAtPath and setAtPath", () => {
  const root = { items: [{ title: { ar: "أول" } }, { title: { ar: "ثاني" } }], other: { kept: true } };

  it("reads a value, and nothing where the path leads nowhere", () => {
    expect(readAtPath(root, ["items", 1, "title", "ar"])).toBe("ثاني");
    expect(readAtPath(root, ["items", 5, "title", "ar"])).toBeUndefined();
    expect(readAtPath(root, ["items", 1, "title", "ar", "x"])).toBeUndefined();
  });

  it("sets one value on a copy and leaves the rest as the same objects", () => {
    const next = setAtPath(root, ["items", 1, "title", "ar"], "جديد");
    expect(next.items[1].title.ar).toBe("جديد");
    expect(root.items[1].title.ar).toBe("ثاني");
    expect(next.other).toBe(root.other);
    expect(next.items[0]).toBe(root.items[0]);
  });

  it("makes what is missing on the way, a list where the next step is a position", () => {
    expect(setAtPath({}, ["pages", 0, "title"], "Home")).toEqual({ pages: [{ title: "Home" }] });
    expect(setAtPath({ a: 1 }, [], { b: 2 })).toEqual({ b: 2 });
  });
});
