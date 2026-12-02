import { describe, expect, it } from "vitest";
import {
  boxContents,
  boxLineKey,
  boxSummary,
  checkBoxLine,
  dropPiece,
  emptyBox,
  filledCount,
  finishBox,
  isBoxFull,
  removeAt,
  type BoxPieceRow,
} from "./box-fill";

describe("filling a box", () => {
  it("drops each piece into the next empty slot", () => {
    let box = emptyBox(9);
    box = dropPiece(box, "baklava");
    box = dropPiece(box, "maamoul");
    expect(box.slice(0, 3)).toEqual(["baklava", "maamoul", null]);
    expect(filledCount(box)).toBe(2);
  });

  it("empties a tapped slot and fills that gap next", () => {
    let box = ["a", "b", "c", null] as Array<string | null>;
    box = removeAt(box, 1);
    expect(box).toEqual(["a", null, "c", null]);
    expect(dropPiece(box, "d")).toEqual(["a", "d", "c", null]);
  });

  it("leaves a full box as it is", () => {
    const full = ["a", "b"];
    expect(dropPiece(full, "c")).toEqual(["a", "b"]);
    expect(isBoxFull(full)).toBe(true);
    expect(isBoxFull([])).toBe(false);
  });

  it("finishes the box with an even mix, the same every time", () => {
    const box = finishBox(["a", "a", null, null, null, null], ["a", "b", "c"]);
    expect(box).toEqual(["a", "a", "b", "c", "b", "c"]);
    expect(finishBox(["a", "a", null, null, null, null], ["a", "b", "c"])).toEqual(box);
    expect(isBoxFull(box)).toBe(true);
  });

  it("keys a box line by its contents, not the order they went in", () => {
    expect(boxLineKey("box9", boxContents(["b", "a", null]))).toBe(boxLineKey("box9", ["a", "b"]));
    expect(boxLineKey("box9", ["a", "b"])).not.toBe(boxLineKey("box9", ["a", "a"]));
  });

  it("counts the contents for the cart and the kitchen", () => {
    expect(
      boxSummary([
        { product_id: "b", name: "بقلاوة" },
        { product_id: "m", name: "معمول" },
        { product_id: "b", name: "بقلاوة" },
      ]),
    ).toBe("2 بقلاوة، 1 معمول");
  });
});

describe("checkBoxLine (server)", () => {
  const box = { id: "box9", box_slots: 3, box_category_id: "pieces" };
  const piece = (over: Partial<BoxPieceRow> = {}): BoxPieceRow => ({
    id: "p",
    category_ids: ["pieces"],
    box_slots: null,
    orderable: true,
    sold_out: false,
    ...over,
  });
  const rows = new Map<string, BoxPieceRow>([
    ["a", piece({ id: "a" })],
    ["b", piece({ id: "b" })],
    ["also", piece({ id: "also", category_ids: ["gifts", "pieces"] })],
    ["gone", piece({ id: "gone", sold_out: true })],
    ["cake", piece({ id: "cake", category_ids: ["cakes"] })],
    ["hidden", piece({ id: "hidden", orderable: false })],
    ["box16", piece({ id: "box16", box_slots: 16 })],
  ]);

  it("accepts a full box of live pieces from its category", () => {
    expect(checkBoxLine(box, ["a", "b", "a"], rows)).toBeNull();
  });

  it("takes a piece filed under the box's category as one of several", () => {
    expect(checkBoxLine(box, ["a", "b", "also"], rows)).toBeNull();
  });

  it("refuses a product that is not a box", () => {
    expect(checkBoxLine({ ...box, box_slots: null }, ["a", "b", "a"], rows)).toBe("not_a_box");
    expect(checkBoxLine({ ...box, box_category_id: null }, ["a", "b", "a"], rows)).toBe("not_a_box");
  });

  it("refuses a box that is not exactly full", () => {
    expect(checkBoxLine(box, ["a", "b"], rows)).toBe("wrong_count");
    expect(checkBoxLine(box, ["a", "b", "a", "b"], rows)).toBe("wrong_count");
  });

  it("refuses sold-out, hidden, foreign, unknown and box pieces", () => {
    for (const bad of ["gone", "cake", "hidden", "box16", "nope"]) {
      expect(checkBoxLine(box, ["a", "b", bad], rows), bad).toBe("piece_unavailable");
    }
  });
});
