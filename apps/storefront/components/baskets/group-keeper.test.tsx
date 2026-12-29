// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupState } from "@scheniders/shared/group-basket";
import { useGroupStore } from "@scheniders/sections/group-basket/store";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { GroupKeeper } from "./group-keeper";

const T = "11111111-1111-4111-8111-111111111111";
const CODE = "sczc9qm4vw";
const group = (version: number) => ({ code: CODE, owner: "علي", names: ["علي", "نور"], pieces: 3, version });
/** What the store says of the basket when a page asks. */
let news: { version: number; state: GroupState };
const asked = vi.fn();
let host: HTMLDivElement;
let root: Root;

const open = (version: number, state: GroupState = "open", inIt = false) =>
  act(async () => root.render(<GroupKeeper tenantId={T} code={CODE} version={version} state={state} served={inIt ? { state, group: group(version) } : null} />));
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
const see = (hidden: boolean) =>
  act(async () => {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
  });

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
  vi.clearAllMocks();
  localStorage.clear();
  useGroupStore.setState({ record: null, over: null });
  news = { version: 7, state: "open" };
  // Not a real Response: reading one takes the clock that these tests hold.
  vi.stubGlobal("fetch", async (url: string) => {
    asked(url);
    return { ok: true, status: 200, json: async () => news };
  });
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe("a basket's page while others fill it", () => {
  it("shows what somebody added within seconds, and is drawn again only for that", async () => {
    await open(7);
    await wait(5_000);
    expect(asked.mock.calls).toEqual([[`/api/group-basket?tenant=${T}&code=${CODE}`]]);
    expect(refresh).not.toHaveBeenCalled();
    news.version = 8;
    await wait(7_500);
    expect(refresh).toHaveBeenCalledOnce();
    // The new page starts over, with the version it shows.
    await open(8);
    await wait(5_000);
    expect(asked).toHaveBeenCalledTimes(3);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("asks ever more rarely, and never while nobody looks at it", async () => {
    await open(7);
    await wait(5 * 60_000);
    // 5, 7.5, 11.25, 16.9 and 25.3 seconds, then every 30.
    expect(asked.mock.calls.length).toBeLessThan(16);
    asked.mockClear();
    await see(true);
    await wait(10 * 60_000);
    expect(asked).not.toHaveBeenCalled();
    await see(false);
    expect(asked).toHaveBeenCalledOnce();
  });

  it("hears that it was ordered, and then asks no more", async () => {
    await open(7);
    news = { version: 7, state: "ordered" };
    await wait(5_000);
    expect(refresh).toHaveBeenCalledOnce();
    await open(7, "ordered");
    asked.mockClear();
    await wait(60_000);
    expect(asked).not.toHaveBeenCalled();
  });

  it("knows at once what this phone itself changed in another tab", async () => {
    await open(7, "open", true);
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => useGroupStore.setState((s) => ({ record: s.record && { ...s.record, group: group(8) } })));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("says itself that the basket is over, in place of the notice on the store's other pages", async () => {
    await open(7, "open", true);
    await act(async () => useGroupStore.setState({ record: null, over: { group: group(7), why: "ordered" } }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(useGroupStore.getState().over).toBeNull();
  });

  it("lets the next tries go on when the line drops", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", async (url: string) => {
      asked(url);
      throw new TypeError("offline");
    });
    await open(7);
    await wait(13_000);
    expect(asked).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();
  });
});
