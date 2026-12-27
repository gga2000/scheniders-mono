import { describe, expect, it } from "vitest";
import { halves } from "./zip";

const J = "\u200d";

describe("the word a zip runs through", () => {
  it("is cut over the stroke that joins two letters, as near the middle as it can", () => {
    expect(halves("افتح")).toEqual({ right: `اف${J}`, left: `${J}تح`, rtl: true });
    expect(halves("بیکەرەوە")).toEqual({ right: `بیک${J}`, left: `${J}ەرەوە`, rtl: true });
  });

  it("never parts a lam from its alef", () => {
    expect(halves("يلا")).toEqual({ right: `ي${J}`, left: `${J}لا`, rtl: true });
    expect(halves("سلام")).toEqual({ right: `س${J}`, left: `${J}لام`, rtl: true });
  });

  it("is cut between words when there are two or more", () => {
    expect(halves("افتح  الجنطة")).toEqual({ right: "افتح", left: "الجنطة", rtl: true });
    expect(halves("Open the bag")).toEqual({ right: "the bag", left: "Open", rtl: false });
  });

  it("holds with letters that never join, one letter, and none", () => {
    expect(halves("دار")).toEqual({ right: "د", left: "ار", rtl: true });
    expect(halves("Open")).toEqual({ right: "en", left: "Op", rtl: false });
    expect(halves("و")).toEqual({ right: "و", left: "", rtl: true });
    expect(halves(" ")).toEqual({ right: "", left: "", rtl: false });
  });
});
