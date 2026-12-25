import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ORDER_ENDPOINT,
  ORDER_SUBMIT_TIMEOUT_MS,
  postOrderWithResubmit,
  readPlacedOrder,
  warmOrderRoute,
} from "./submit-order";

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

const ENDPOINT = "/api/checkout/orders";
const BODY = JSON.stringify({ idempotency_key: "key-0001-abcdef" });

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A request that never answers — until its signal aborts it. */
function hanging(_url: string, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("The operation was aborted.", "AbortError")),
    );
  });
}

function stubFetch(...impls: FetchFn[]) {
  const fn = vi.fn<FetchFn>();
  for (const impl of impls) fn.mockImplementationOnce(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("postOrderWithResubmit", () => {
  it("returns the first answer and never resends", async () => {
    const fetchFn = stubFetch(async () => json(200, { success: true, orderNumber: "SH-1" }));
    const onResubmit = vi.fn();
    const out = await postOrderWithResubmit(ENDPOINT, BODY, { onResubmit });
    expect(out).toEqual({ kind: "answered", ok: true, status: 200, data: { success: true, orderNumber: "SH-1" } });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onResubmit).not.toHaveBeenCalled();
  });

  it("passes a 4xx through as the answer — a refused order is not resent", async () => {
    const fetchFn = stubFetch(async () => json(422, { success: false, error: "x" }));
    const onResubmit = vi.fn();
    const out = await postOrderWithResubmit(ENDPOINT, BODY, { onResubmit });
    expect(out).toMatchObject({ kind: "answered", ok: false, status: 422 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(onResubmit).not.toHaveBeenCalled();
  });

  it("does not give up on an attempt before the deadline", async () => {
    vi.useFakeTimers();
    const fetchFn = stubFetch(hanging);
    const onResubmit = vi.fn();
    void postOrderWithResubmit(ENDPOINT, BODY, { onResubmit });
    await vi.advanceTimersByTimeAsync(ORDER_SUBMIT_TIMEOUT_MS - 1);
    expect(onResubmit).not.toHaveBeenCalled();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("after a timeout, resends the identical body once and returns that answer", async () => {
    vi.useFakeTimers();
    const fetchFn = stubFetch(hanging, async () => json(200, { success: true, replayed: true }));
    const onResubmit = vi.fn();
    const pending = postOrderWithResubmit(ENDPOINT, BODY, { onResubmit });
    await vi.advanceTimersByTimeAsync(ORDER_SUBMIT_TIMEOUT_MS);
    const out = await pending;
    expect(out).toMatchObject({ kind: "answered", ok: true, data: { replayed: true } });
    expect(onResubmit).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[0]?.[1]?.body).toBe(BODY);
    expect(fetchFn.mock.calls[1]?.[1]?.body).toBe(BODY);
    expect(fetchFn.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("ends each try at its deadline when the request is held back and never looks at the signal", async () => {
    vi.useFakeTimers();
    // What the bot check does while its script does not answer.
    const held: FetchFn = () => new Promise(() => {});
    const fetchFn = stubFetch(held, held);
    const pending = postOrderWithResubmit(ENDPOINT, BODY, { onResubmit: vi.fn() });
    await vi.advanceTimersByTimeAsync(ORDER_SUBMIT_TIMEOUT_MS * 2);
    expect(await pending).toEqual({ kind: "unconfirmed" });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    // Let go too late, the first one must not leave the phone.
    expect(fetchFn.mock.calls.map(([, init]) => init?.signal?.aborted)).toEqual([true, true]);
  });

  it("treats a 5xx as no answer and resends once", async () => {
    const fetchFn = stubFetch(
      async () => json(503, { success: false, retryable: true }),
      async () => json(200, { success: true }),
    );
    const onResubmit = vi.fn();
    const out = await postOrderWithResubmit(ENDPOINT, BODY, { onResubmit });
    expect(out).toMatchObject({ kind: "answered", ok: true, status: 200 });
    expect(onResubmit).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("is unconfirmed when the resend gets no answer either", async () => {
    const fetchFn = stubFetch(
      async () => {
        throw new TypeError("Failed to fetch");
      },
      async () => {
        throw new TypeError("Failed to fetch");
      },
    );
    const out = await postOrderWithResubmit(ENDPOINT, BODY, { onResubmit: vi.fn() });
    expect(out).toEqual({ kind: "unconfirmed" });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  describe("when the phone lost its connection", () => {
    const dropped = async () => {
      throw new TypeError("Failed to fetch");
    };
    let win: EventTarget;
    beforeEach(() => {
      win = new EventTarget();
      vi.stubGlobal("window", win);
      vi.stubGlobal("navigator", { onLine: false });
    });

    it("holds the resend until the connection is back, then sends it", async () => {
      vi.useFakeTimers();
      const fetchFn = stubFetch(dropped, async () => json(200, { success: true, replayed: true }));
      const onResubmit = vi.fn();
      const pending = postOrderWithResubmit(ENDPOINT, BODY, { onResubmit });
      await vi.advanceTimersByTimeAsync(3000);
      // "Checking" shows at once; nothing is sent into a dead network.
      expect(onResubmit).toHaveBeenCalledTimes(1);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      vi.stubGlobal("navigator", { onLine: true });
      win.dispatchEvent(new Event("online"));
      const out = await pending;
      expect(out).toMatchObject({ kind: "answered", ok: true, data: { replayed: true } });
      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(fetchFn.mock.calls[1]?.[1]?.body).toBe(BODY);
    });

    it("still resends after one deadline without a connection, and is unconfirmed if that fails", async () => {
      vi.useFakeTimers();
      const fetchFn = stubFetch(dropped, dropped);
      const pending = postOrderWithResubmit(ENDPOINT, BODY, { onResubmit: vi.fn() });
      await vi.advanceTimersByTimeAsync(ORDER_SUBMIT_TIMEOUT_MS - 1);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(await pending).toEqual({ kind: "unconfirmed" });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });
  });
});

describe("readPlacedOrder", () => {
  it("keeps the fields a placed order answers with", () => {
    expect(
      readPlacedOrder({
        success: true,
        orderNumber: "SH-0001",
        orderId: "order-1",
        upsellToken: "tok",
        total: 23000,
      }),
    ).toEqual({ orderNumber: "SH-0001", orderId: "order-1", upsellToken: "tok", total: 23000 });
  });

  it("reads duplicate only when it is literally true", () => {
    expect(readPlacedOrder({ success: true, duplicate: true }).duplicate).toBe(true);
    expect(readPlacedOrder({ success: true, duplicate: "true" }).duplicate).toBeUndefined();
  });

  it("drops a mistyped field without doubting the rest", () => {
    expect(readPlacedOrder({ orderNumber: 42, total: 23000 })).toEqual({ total: 23000 });
  });

  it("reads nothing from a missing or non-object body", () => {
    expect(readPlacedOrder(null)).toEqual({});
    expect(readPlacedOrder("ok")).toEqual({});
  });
});

describe("warmOrderRoute", () => {
  it("sends one uncached, low-priority GET to the order route", () => {
    const fetchFn = stubFetch(async () => new Response(null, { status: 204 }));
    warmOrderRoute(ORDER_ENDPOINT);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("/api/checkout/orders");
    expect(init).toMatchObject({ method: "GET", cache: "no-store", priority: "low" });
  });

  it("a warm-up with no answer neither throws nor rejects", async () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(() => warmOrderRoute(ORDER_ENDPOINT)).not.toThrow();
    await vi.waitFor(() => expect(debug).toHaveBeenCalledTimes(1));
  });
});
