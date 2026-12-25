// =====================================================================
// submit-order — post a COD order without ever losing the buyer
// =====================================================================
// A bare fetch has no deadline: on a stalled mobile connection the spinner
// ran forever. Here each attempt has one (ORDER_SUBMIT_TIMEOUT_MS). When an
// attempt gets no answer — a timeout, a network failure, or a 5xx (the
// server saying the failure was its own) — the SAME body, so the same
// idempotency key, is sent exactly once more. The server answers a key it
// has already seen with that order (the EC17 replay lookup runs before any
// validation), so the resend is a status check, never a second order. If
// the resend is not answered either the outcome is "unconfirmed": the order
// may or may not exist, and the caller must say so and offer a way out.
// =====================================================================

/** The order route both order forms post to (and warm, see warmOrderRoute). */
export const ORDER_ENDPOINT = "/api/checkout/orders";

/** Per-attempt deadline: room for a slow 3G round trip through the
 *  checkout's database reads, short enough not to strand the buyer. */
export const ORDER_SUBMIT_TIMEOUT_MS = 20_000;

export type OrderPostOutcome =
  | { kind: "answered"; ok: boolean; status: number; data: unknown }
  | { kind: "unconfirmed" };

export interface PostOrderOptions {
  /** Called once, right before the resend — the "checking your order" state.
   *  Leave it out where the spinner already covers the resend. */
  onResubmit?: () => void;
  /** Per-attempt deadline; defaults to ORDER_SUBMIT_TIMEOUT_MS. */
  timeoutMs?: number;
}

type Answer = { ok: boolean; status: number; data: unknown };

/** What a successful order POST answers with. Each field is read on its own
 *  and dropped if it is not the expected type: the 2xx status IS the answer,
 *  so an unreadable field means a missing order number, never a doubted
 *  order. `duplicate` is only ever true when the server says so. */
export interface PlacedOrder {
  orderNumber?: string;
  /** The order's id — which order the post-purchase offer grows. */
  orderId?: string;
  /** Proof this browser placed it (server-minted, short-lived). */
  upsellToken?: string;
  /** A post-purchase deal is coming for this order (a hint for the
   *  thank-you page's cover; the upsell route decides the deal). */
  dealPending?: boolean;
  total?: number;
  /** The delivery fee recorded on the order, part of `total`. */
  deliveryFee?: number;
  /** The shop's sorry credit that came off this order. */
  credit?: number;
  /** The soft duplicate guard answered: this phone ordered these products
   *  minutes ago, and no new order was created. */
  duplicate?: boolean;
}

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

/** Narrow a 2xx order answer's body; a body that is not an object (none, or
 *  unreadable — see attempt) carries no fields. */
export function readPlacedOrder(data: unknown): PlacedOrder {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const d = data as Record<string, unknown>;
  const order: PlacedOrder = {};
  const orderNumber = str(d.orderNumber);
  const orderId = str(d.orderId);
  const upsellToken = str(d.upsellToken);
  const total = num(d.total);
  const deliveryFee = num(d.deliveryFee);
  const credit = num(d.credit);
  const duplicate = bool(d.duplicate);
  const dealPending = bool(d.dealPending);
  if (orderNumber !== undefined) order.orderNumber = orderNumber;
  if (orderId !== undefined) order.orderId = orderId;
  if (upsellToken !== undefined) order.upsellToken = upsellToken;
  if (total !== undefined) order.total = total;
  if (deliveryFee !== undefined) order.deliveryFee = deliveryFee;
  if (credit !== undefined) order.credit = credit;
  if (duplicate !== undefined) order.duplicate = duplicate;
  if (dealPending !== undefined) order.dealPending = dealPending;
  return order;
}

async function send(url: string, body: string, signal: AbortSignal): Promise<Answer | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal,
    });
    if (res.status >= 500) {
      console.warn(`[submit-order] attempt answered ${res.status}; resending with the same key`);
      return null;
    }
    let data: unknown = null;
    try {
      data = await res.json();
    } catch (error: unknown) {
      // The status IS the answer (2xx: the order was placed; 4xx: it was
      // refused); an unreadable body only means no order number / message,
      // which every caller already handles.
      console.warn("[submit-order] response body was unreadable", error);
    }
    return { ok: res.ok, status: res.status, data };
  } catch (error: unknown) {
    // Timed out or the network dropped. The request may still have reached
    // the server and placed the order before the answer was lost, so this is
    // "unknown" — not "nothing was submitted".
    console.warn("[submit-order] attempt got no answer", error);
    return null;
  }
}

/** One try with a deadline. The deadline ends the wait itself, not only the
 *  request: the bot check holds an order back until its own script answers,
 *  and never looks at the signal, so a script that failed to load kept the
 *  spinner turning for ever. An order it lets go after the deadline is
 *  stopped by the signal. */
async function attempt(url: string, body: string, timeoutMs: number): Promise<Answer | null> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, timeoutMs);
  });
  try {
    return await Promise.race([send(url, body, controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Resolves once the browser reports a connection again, or after `maxMs`.
 *  On a phone that just lost signal the resend would fail at once (measured:
 *  both tries spent in 50 ms), turning a two-second drop into "unconfirmed";
 *  waiting for the `online` event lets that resend land instead. Resolves at
 *  once when the browser says it is online, or cannot say. */
function connectionBack(maxMs: number): Promise<void> {
  if (typeof navigator === "undefined" || navigator.onLine !== false) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("online", done);
      resolve();
    };
    const timer = setTimeout(done, maxMs);
    window.addEventListener("online", done);
  });
}

/** Wakes the order route while the shopper fills the form; the forms call it
 *  once, when the shopper starts on them.
 *  A fresh server instance loads the route's code on its first request
 *  (~400 ms measured); a GET sent when the shopper starts the form moves that
 *  cost off the order button. The order never depends on it: a warm-up that
 *  gets no answer only means the order pays the load itself, as it did
 *  before, so the failure is logged at debug level and nothing else. */
export function warmOrderRoute(url: string): void {
  if (typeof fetch === "undefined") return;
  fetch(url, { method: "GET", cache: "no-store", priority: "low" }).catch((error: unknown) => {
    console.debug("[submit-order] order route warm-up got no answer", error);
  });
}

/** POST `body` to `url`: one attempt, and one same-body resend if the first
 *  is not answered (sent when the connection is back, see connectionBack).
 *  Never throws. */
export async function postOrderWithResubmit(
  url: string,
  body: string,
  opts: PostOrderOptions = {},
): Promise<OrderPostOutcome> {
  const timeoutMs = opts.timeoutMs ?? ORDER_SUBMIT_TIMEOUT_MS;
  const first = await attempt(url, body, timeoutMs);
  if (first) return { kind: "answered", ...first };
  opts.onResubmit?.();
  await connectionBack(timeoutMs);
  const second = await attempt(url, body, timeoutMs);
  if (second) return { kind: "answered", ...second };
  return { kind: "unconfirmed" };
}
