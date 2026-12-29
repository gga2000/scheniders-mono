import { describe, expect, it } from "vitest";
import { ARRANGEMENTS, phoneRows, pictureRows, priceDigits, shopName, type StyledLook } from "./arrangement";

const LOOKS = Object.keys(ARRANGEMENTS) as StyledLook[];

describe("the rows of a look", () => {
  it.each(LOOKS)("%s puts every product of a picture in a row, in order", (look) => {
    for (let count = 1; count <= 8; count++) {
      const products = Array.from({ length: count }, (_, i) => i);
      const rows = pictureRows(products, look);
      expect(rows.flat()).toEqual(products);
      expect(rows.every((row) => row.length > 0)).toBe(true);
    }
  });

  it("leaves the last row of a phone short, never a product out", () => {
    expect(phoneRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(phoneRows([1, 2], 1)).toEqual([[1], [2]]);
    expect(phoneRows([], 2)).toEqual([]);
  });
});

describe("shopName", () => {
  const drawn = (name: string, room: Parameters<typeof shopName>[1], logo: string | null = null) => {
    const { style, "data-lines": lines } = shopName({ name, logo }, room, [0.5, 0.6]);
    return { size: parseInt((style as Record<string, string>)["--pl-shop"], 10), lines };
  };

  it("writes a short name at the look's largest size, and a longer one as large as its line lets it", () => {
    expect(drawn("وردة", [68, 330])).toEqual({ size: 68, lines: 1 });
    // Three letters no other one joins, each as wide as a letter goes by: 300 / (3 x 1 x 0.5).
    expect(drawn("ورد", [500, 300])).toEqual({ size: 200, lines: 1 });
  });

  it("knows a wide letter from a thin one, and a letter that ends its word", () => {
    const size = (name: string) => drawn(name, [500, 300]).size;
    expect(size("سسسس")).toBeLessThan(size("لللل"));
    expect(size("تتتت")).toBeLessThan(size("تتتا"));
    expect(size("MOW")).toBeLessThan(size("ill"));
  });

  it("breaks a long name where its two lines come out most even", () => {
    const longerLine = drawn("معرض النور للمفروشات", [68, 330, 1]);
    expect(longerLine.lines).toBe(1);
    expect(drawn("معرض النور للمفروشات والأجهزة المنزلية", [68, 330])).toEqual({ size: longerLine.size, lines: 2 });
  });

  it("goes to two lines only when that makes the name a quarter larger", () => {
    expect(drawn("عطور الرافدين", [150, 540, 118])).toEqual({ size: 118, lines: 2 });
    expect(drawn("عطور الرافدين", [150, 540, 100])).toEqual({ size: 82, lines: 1 });
  });

  it("makes room for the logo", () => {
    expect(drawn("عطور الرافدين", [56, 288, 46, 172], "logo.webp")).toEqual({ size: 45, lines: 2 });
    expect(drawn("عطور الرافدين", [56, 288, 46, 172])).toEqual({ size: 44, lines: 1 });
  });

  it("knows a name in English letters, which the faces letter differently", () => {
    const alphabet = (name: string) => shopName({ name, logo: null }, [68, 330], [0.5, 0.6])["data-name"];
    expect([alphabet("Envoy"), alphabet("إنفوي"), alphabet("Envoy إنفوي")]).toEqual(["latin", "arabic", "arabic"]);
  });
});

describe("priceDigits", () => {
  it("counts a comma as half a digit and «من» as one and a half", () => {
    const wide = (price: number, from = false) => priceDigits({ price, from });
    expect([wide(750), wide(1000), wide(88500), wide(888500), wide(28885000)]).toEqual([3, 4.5, 5.5, 6.5, 9]);
    expect(wide(88500, true)).toBe(7);
  });
});
