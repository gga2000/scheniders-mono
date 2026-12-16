import { describe, expect, it } from "vitest";
import { appendOlder, streamView, takeFresh } from "./order-stream";

type O = { id: string; at: string; status: string };
const o = (id: string, minute: number, status = "new"): O => ({
  id,
  at: `2026-12-16T10:${String(minute).padStart(2, "0")}:00.000Z`,
  status,
});

describe("the All orders stream never jumps", () => {
  it("keeps the person's list and holds newer orders under the bar", () => {
    const shown = [o("b", 20), o("a", 10)];
    const head = [o("d", 40), o("c", 30), o("b", 20), o("a", 10)];
    const view = streamView(shown, head);
    expect(view.list.map((x) => x.id)).toEqual(["b", "a"]);
    expect(view.fresh.map((x) => x.id)).toEqual(["d", "c"]);
    expect(view.gap).toBe(false);
  });

  it("updates an order the person sees in place, without moving it", () => {
    const shown = [o("b", 20, "new"), o("a", 10, "new")];
    const head = [o("b", 20, "confirmed"), o("a", 10, "new")];
    const view = streamView(shown, head);
    expect(view.list.map((x) => `${x.id}:${x.status}`)).toEqual(["b:confirmed", "a:new"]);
    expect(view.fresh).toEqual([]);
  });

  it("does not call an older order that left a filter and came back new", () => {
    const shown = [o("c", 30), o("a", 10)];
    const head = [o("c", 30), o("b", 20), o("a", 10)];
    expect(streamView(shown, head).fresh).toEqual([]);
  });

  it("puts the new ones on top when the person takes them in", () => {
    const shown = [o("b", 20), o("a", 10)];
    const head = [o("c", 30), o("b", 20), o("a", 10)];
    expect(takeFresh(shown, head).map((x) => x.id)).toEqual(["c", "b", "a"]);
  });

  it("starts again from the newest page when more came in than a page holds", () => {
    const shown = [o("a", 10)];
    const head = [o("d", 40), o("c", 30), o("b", 20)];
    const view = streamView(shown, head);
    expect(view.gap).toBe(true);
    expect(takeFresh(shown, head).map((x) => x.id)).toEqual(["d", "c", "b"]);
  });

  it("adds an older page under the list once", () => {
    const shown = [o("c", 30), o("b", 20)];
    expect(appendOlder(shown, [o("b", 20), o("a", 10)]).map((x) => x.id)).toEqual(["c", "b", "a"]);
  });

  it("orders of the same second are told apart by id, as the database pages", () => {
    const shown = [o("m", 20)];
    const head = [o("z", 20), o("m", 20), o("a", 20)];
    expect(streamView(shown, head).fresh.map((x) => x.id)).toEqual(["z"]);
  });
});
