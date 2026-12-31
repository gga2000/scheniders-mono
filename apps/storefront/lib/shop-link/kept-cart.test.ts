import { afterEach, describe, expect, it, vi } from "vitest";
import { newId, readKept } from "./kept-cart";

afterEach(() => vi.unstubAllGlobals());

describe("the list as the phone keeps it", () => {
  it("reads back what it kept", () => {
    const cart = { id: "a", dozens: { x: 2 } };
    expect(readKept(JSON.stringify(cart))).toEqual(cart);
  });

  it("takes only whole dozens over zero", () => {
    expect(readKept(JSON.stringify({ id: "a", dozens: { x: 2, y: 0, z: -1, w: 1.5, v: "3" } }))).toEqual({ id: "a", dozens: { x: 2 } });
  });

  it.each([null, "", "{", "[]", "3", '{"id":"a"}', '{"dozens":{"x":1}}', '{"id":"a","dozens":[1]}', '{"id":"a","dozens":{}}'])("finds nothing in %s", (raw) => {
    expect(readKept(raw)).toBeNull();
  });

  it("makes an id where the browser has no randomUUID", () => {
    vi.stubGlobal("crypto", { getRandomValues: (b: Uint8Array) => b.fill(255) });
    expect(newId()).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
  });
});
