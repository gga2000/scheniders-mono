// @vitest-environment jsdom
// A change that glides: it is always on the page, whatever the browser can do.

import { afterEach, describe, expect, it, vi } from "vitest";
import { glide } from "./glide";

const calm = (matches: boolean) => vi.stubGlobal("matchMedia", () => ({ matches }));
const withTransitions = (start?: (change: () => void) => { ready: Promise<void> }) => Object.assign(document, { startViewTransition: start });

afterEach(() => {
  withTransitions(undefined);
  vi.unstubAllGlobals();
});

describe("glide", () => {
  const steps = () => {
    const seen: string[] = [];
    return { seen, run: () => glide(() => seen.push("change"), () => seen.push("then")) };
  };

  it("makes the change inside the browser's move, and what follows it in the same one", () => {
    calm(false);
    const start = vi.fn((change: () => void) => {
      change();
      return { ready: Promise.resolve() };
    });
    withTransitions(start);
    const { seen, run } = steps();
    run();
    expect(start).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(["change", "then"]);
  });

  it("just makes it where the browser can't, or the shopper asked for less motion", () => {
    calm(false);
    const old = steps();
    old.run();
    expect(old.seen).toEqual(["change", "then"]);

    calm(true);
    const start = vi.fn();
    withTransitions(start);
    const still = steps();
    still.run();
    expect(start).not.toHaveBeenCalled();
    expect(still.seen).toEqual(["change", "then"]);
  });

  it("does not report a move that a newer one replaced", async () => {
    calm(false);
    const reported = vi.fn();
    process.on("unhandledRejection", reported);
    withTransitions((change) => {
      change();
      return { ready: Promise.reject(new DOMException("Transition was skipped", "AbortError")) };
    });
    steps().run();
    await new Promise((done) => setTimeout(done, 0));
    process.off("unhandledRejection", reported);
    expect(reported).not.toHaveBeenCalled();
  });
});
