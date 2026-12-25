import { expect, it } from "vitest";
import { isPieceCheckPath, isStickerCode, pieceCheckPath, stickerCodeFromScan } from "./piece-check";

it("reads a sticker's code out of the link a scanner types, in any letter case, on any of the shop's addresses", () => {
  for (const scan of ["https://shop.usefermi.com/check/K7M2A9QXA4", " HTTPS://SHOP.EXAMPLE/CHECK/k7m2a9qxa4\n", "http://localhost:3101/s/shop/check/K7M2A9QXA4/"]) {
    expect(stickerCodeFromScan(scan), scan).toBe("K7M2A9QXA4");
  }
});

it("leaves every other scan alone", () => {
  for (const scan of ["K7M2A9QXA4", "4261200001", "https://shop.usefermi.com/products/K7M2A9QXA4", "https://shop.usefermi.com/check/352099001761481", ""]) {
    expect(stickerCodeFromScan(scan), scan).toBeNull();
  }
});

it("knows the shape of a sticker's code", () => {
  expect(isStickerCode("K7M2A9QXA4")).toBe(true);
  for (const text of ["k7m2a9qxa4", "K7M2A9QXA", "K7M2A9QXA44", "K7M2A9QXA0", "K7M2A9QXI4", "4261200001"]) expect(isStickerCode(text), text).toBe(false);
});

it("knows the check page, and keeps a typed number whole in its address", () => {
  expect(pieceCheckPath()).toBe("/check");
  expect(pieceCheckPath("35/2099 #1")).toBe("/check/35%2F2099%20%231");
  for (const path of ["/check", "/check/K7M2A9QXA4", "/s/shop/check/1"]) expect(isPieceCheckPath(path), path).toBe(true);
  for (const path of ["/", "/checkout", "/products/check"]) expect(isPieceCheckPath(path), path).toBe(false);
});
