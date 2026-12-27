import { describe, expect, it } from "vitest";
import { groupMessage, groupName, groupPreview, type GroupLine } from "./group-basket";
import { groupMark, mergeParts, shareOut } from "./group-parts";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const line = (n: number, quantity = 1, more: Partial<GroupLine> = {}): GroupLine => ({ product_id: ID(n), variant_id: null, quantity, ...more });

describe("everybody's parts as one order", () => {
  it("joins what several people took, and keeps sizes, boxes and wraps apart", () => {
    const merged = mergeParts([
      [line(1), line(2, 1, { variant_id: ID(20) })],
      [line(1, 2), line(1, 1, { gift_wrap: true }), line(2, 1, { variant_id: ID(21) })],
      [],
      [line(3, 1, { box_pieces: [ID(5), ID(6)] }), line(3, 1, { box_pieces: [ID(6), ID(5)] })],
    ]);
    expect(merged.map((l) => [l.product_id, l.variant_id, l.gift_wrap ?? false, l.quantity])).toEqual([
      [ID(1), null, false, 3],
      [ID(2), ID(20), false, 1],
      [ID(1), null, true, 1],
      [ID(2), ID(21), false, 1],
      // One box in another order is the same box.
      [ID(3), null, false, 2],
    ]);
  });

  it("gives what is left to whoever joined first", () => {
    const parts = [[line(1, 2)], [line(1, 2), line(2)], [line(1)]];
    const merged = mergeParts(parts);
    expect(shareOut(parts, merged, [3, 0])).toEqual([
      [{ at: 0, asked: 2, quantity: 2 }],
      [{ at: 0, asked: 2, quantity: 1 }, { at: 1, asked: 1, quantity: 0 }],
      [{ at: 0, asked: 1, quantity: 0 }],
    ]);
  });

  it("marks what the order takes: a quantity, a price and a piece each change it, a name does not", () => {
    const merged = [line(1, 2), line(2)];
    const mark = groupMark(merged, [2, 1], [10_000, 5_000]);
    expect(mark).toBe(groupMark(merged, [2, 1], [10_000, 5_000]));
    const others = [groupMark(merged, [1, 1], [10_000, 5_000]), groupMark(merged, [2, 1], [9_000, 5_000]), groupMark([line(1, 2), line(3)], [2, 1], [10_000, 5_000])];
    expect(new Set([mark, ...others]).size).toBe(4);
  });
});

describe("the words", () => {
  it("calls somebody by the first name, or by what they wrote", () => {
    expect(["علي حسين", "أبو علي", "  Ali  ", "علي2", "زبون", "نور!", "!!", "❤️❤️"].map(groupName)).toEqual(["علي", "أبو علي", "Ali", "علي2", "زبون", "نور", "", ""]);
    expect(groupName("ن".repeat(90))).toHaveLength(40);
  });

  it("says whose basket it is and what to do, in the store's language", () => {
    expect(groupPreview("علي", "شنايدر", "ar")).toEqual({ title: "سلة علي: ضيف اللي تريده", line: "شنايدر، توصيلة وحدة للكل" });
    expect(groupPreview("Ali", "Schneider", "en").title).toBe("Ali's basket: add what you like");
    expect(groupMessage("https://s.example/g/k7m2p9x4wd", "ar")).toBe("سويت سلة وحدة إلنا كلنا، ضيفوا اللي تريدونه:\nhttps://s.example/g/k7m2p9x4wd");
  });
});
