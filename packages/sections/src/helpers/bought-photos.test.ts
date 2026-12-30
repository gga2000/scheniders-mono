import { describe, expect, it } from "vitest";
import { photosOf } from "./bought-photos";

describe("photosOf", () => {
  it("names each photo once, in the order of the lines", () => {
    expect(photosOf([{ image_url: "/b.webp" }, { image_url: "/a.webp" }, { image_url: "/b.webp" }])).toEqual(["/b.webp", "/a.webp"]);
  });

  it("leaves out the lines that have no photo", () => {
    expect(photosOf([{ image_url: null }, { image_url: "" }, { image_url: "/a.webp" }])).toEqual(["/a.webp"]);
  });
});
