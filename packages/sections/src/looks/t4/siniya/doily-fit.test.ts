import { describe, expect, it } from "vitest";
import { ORDER_STEPS, resolveSteps } from "../shell/order-steps";
import { fitsDoily, fitsSmallDoily } from "./doily-fit";

describe("words on a round paper", () => {
  it.each(["ar", "en", "ku"] as const)("holds the steps a shop starts with (%s)", (locale) => {
    for (const step of resolveSteps(ORDER_STEPS, locale)) expect(fitsDoily(step.title, step.body), step.title).toBe(true);
  });

  it("holds a title without words under it", () => {
    expect(fitsDoily("نتواصل وياك ونأكد", "")).toBe(true);
  });

  it("does not hold a long explanation", () => {
    const body = "نتصل بيك خلال ساعة حتى نأكد العنوان والوقت، وإذا ما رديت نحاول مرة ثانية باليوم الثاني، وإذا تحب نأجل الطلب بس خبرنا.";
    expect(fitsDoily("نتواصل وياك ونأكد", body)).toBe(false);
  });

  it("does not hold a title that is a whole sentence", () => {
    expect(fitsDoily("Choose the sweets you like and add them to the cart", "Then write your name and number.")).toBe(false);
  });

  it("holds a detail of a few words, not one that is a whole sentence", () => {
    expect(fitsSmallDoily("بدون مواد حافظة")).toBe(true);
    expect(fitsSmallDoily("Handmade with the best materials we could find")).toBe(false);
  });
});
