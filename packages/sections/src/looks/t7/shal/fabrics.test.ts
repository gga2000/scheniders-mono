import { expect, it } from "vitest";
import type { Product } from "../../../types";
import { answerOf } from "./fabric_sheer";
import { namedIn } from "./named";

const scarf = (name: string) => ({ name }) as Product;
const CHIFFON = { ar: "شيفون", en: "Chiffon", ku: "شیفۆن" };

it("the answer follows the merchant's number, in the shopper's language", () => {
  expect([0, 14, 15, 44, 45, 100].map((n) => answerOf(n, "en"))).toEqual(["Not sheer", "Not sheer", "A little", "A little", "Sheer", "Sheer"]);
  expect(answerOf(60, "ar")).toBe("يشف");
  expect(answerOf(60, "ku")).toBe("دیارە");
});

it("a scarf named in Arabic is found for whoever reads English", () => {
  expect(namedIn(scarf("شال شيفون بيج"), CHIFFON, "en")).toBe("شيفون");
  expect(namedIn(scarf("Beige chiffon scarf"), CHIFFON, "ar")).toBe("Chiffon");
  expect(namedIn(scarf("شال قطن"), CHIFFON, "ar")).toBeUndefined();
});
