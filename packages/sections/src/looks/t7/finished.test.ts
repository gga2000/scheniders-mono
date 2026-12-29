import { describe, expect, it } from "vitest";
import { finished, hexOrEmpty } from "./finished";

describe("rows a merchant is still filling in", () => {
  const own = [{ hex: "#d20e1a" }, { hex: "#f1e2cf" }];
  const filled = (row: { hex: string }) => row.hex !== "";

  it("leaves out a row with nothing in it yet", () => {
    expect(finished([{ hex: "#111111" }, { hex: "" }], filled, own)).toEqual([{ hex: "#111111" }]);
  });

  it("keeps the look's own rows while too few are filled", () => {
    expect(finished([{ hex: "" }], filled, own)).toEqual(own);
    expect(finished([{ hex: "#111111" }, { hex: "" }], filled, own, 2)).toEqual(own);
  });

  it("takes a colour or nothing, never half a colour", () => {
    expect(["", "#d20e1a", "#d20", "red"].map((v) => hexOrEmpty.safeParse(v).success)).toEqual([true, true, false, false]);
  });
});
