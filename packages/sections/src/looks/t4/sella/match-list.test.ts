import { describe, expect, it } from "vitest";
import { splitList } from "../shell/split-list";
import { amountIn, matchLine, type ListItem } from "./match-list";

const item = (name: string, left = 5): ListItem => ({
  id: name,
  name,
  words: name,
  price: 1000,
  compareAt: null,
  image: null,
  href: "/",
  left,
  byVariant: false,
});
const shop = [item("طماطة 1 كغم"), item("صمون حجري 8 قطع"), item("تمن عنبر 1 كغم"), item("بيض 12 بيضة", 0), item("بيض بلدي"), item("Milk 1 litre")];

describe("the shopping list", () => {
  it("cuts a pasted list into one thing per line", () => {
    expect(splitList("طماطة، خبز\n2 بيض\n\n")).toEqual(["طماطة", "خبز", "2 بيض"]);
  });

  it("finds a thing by its name, whatever amount is written beside it", () => {
    expect(matchLine("كيلو طماطة", shop)?.name).toBe("طماطة 1 كغم");
    expect(matchLine("milk", shop)?.name).toBe("Milk 1 litre");
  });

  it("knows a thing by its other everyday name", () => {
    expect(matchLine("خبز", shop)?.name).toBe("صمون حجري 8 قطع");
    expect(matchLine("رز", shop)?.name).toBe("تمن عنبر 1 كغم");
  });

  it("prefers what can be ordered, and says nothing for what is not sold", () => {
    expect(matchLine("بيض", shop)?.name).toBe("بيض بلدي");
    expect(matchLine("موز", shop)).toBeNull();
    expect(matchLine("2 كيلو", shop)).toBeNull();
  });

  it("reads the amount in both kinds of digits", () => {
    expect(amountIn("2 بيض")).toBe(2);
    expect(amountIn("بيض ٣")).toBe(3);
    expect(amountIn("بيض")).toBe(1);
  });
});
