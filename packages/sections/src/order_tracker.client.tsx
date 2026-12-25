// =====================================================================
// Section — order_tracker
// =====================================================================
// Order lookup + status timeline. Lookups POST `{ tenant_id, phone,
// order_number? }` to `/api/orders/lookup`; the response's customer stage
// picks the merchant's narrative and lights the 5-step timeline. Its
// `confirmation_sent` (the platform's send log, as on the thank-you call
// card) is the one fact that lets the narrative name WhatsApp, and
// `door_cash` the one that lets it speak of cash.
//
// Contract (P1-24, revised 2026-11-01): the phone is required, the order
// number is optional.
//   - phone + number: one order, and (both matching) the customer's name
//     and governorate.
//   - phone alone: the phone's latest orders (at most five): stage, date,
//     piece count. No number, no name, no address, no product. A phone is
//     weaker proof than phone + number, so it unlocks less.
//   - number alone is never accepted: numbers are sequential, so it would
//     let anyone walk every order's status.
// `lookup_method` is kept in the schema so stored configs parse.
//
// Live: once a lookup succeeds the page re-asks every two minutes while the
// tab is visible (and once on return to the tab or to the network), until
// every order shown has reached a final stage. The interval sits inside the
// API's per-phone limit (10 per 10 minutes) with room left for the shopper's
// own tries; past the limit it waits as long as the API says. While the last
// refresh failed the page does not say that it updates by itself. A stage
// change is announced to screen readers.
// =====================================================================
// Client half of `order_tracker` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./order_tracker.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  TIMELINE_STAGES,
  formatIraqiPhoneDisplay,
  governorateLabel,
  isValidIraqiMobile,
  resolveI18n,
  coerceStage,
  resolveNarrative,
  type CustomerOrderStage,
  type DoorCash,
  type OrderStatusNarrative,
  type ResolvedNarrative,
  type TimelineStage,
  type TrackerChannels,
  type StoreConfigV2,
} from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { CenteredSectionHeader, MaterialIcon, WhatsAppIcon } from "./helpers/primitives";
import { readCustomerMemory } from "./helpers/customer-memory";
import { EarlyForm } from "./helpers/early-form-element";
import { formatPieces } from "./helpers/format";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { SOFT_CARD, SOFT_LABEL, SOFT_PRIMARY, SOFT_QUIET, SoftPrimaryBody, SoftWhatsappLink } from "./helpers/soft-commerce";
import { OpenOrderPage } from "./order_tracker_open_page.client";
import { RoadNotice } from "./helpers/road-notice";
import { clockText, dateText } from "./helpers/store-date";
import { StoreLink } from "./helpers/store-context";
import { FIELD_BORDER, cn } from "./helpers/utils";
import { resolveTenantWhatsapp, resolveTrackerContact, whatsappDigits } from "./helpers/whatsapp";
import type { ClientSectionContext } from "./_types";
import type { Props } from "./order_tracker";

/** The stops' own short labels. The words for the CURRENT stage come from
 *  the merchant's narratives. */
const STAGE_STRINGS = {
  placed: { en: "Placed", ar: "وصل الطلب", ku: "وەرگیرا" },
  awaiting_confirmation: { en: "You confirm", ar: "تأكيدك", ku: "پەسەندی تۆ" },
  confirmed: { en: "Confirmed", ar: "مؤكد", ku: "پەسەندکرا" },
  shipped: { en: "On the way", ar: "بالطريق", ku: "لە ڕێگایە" },
  delivered: { en: "Delivered", ar: "تم التسليم", ku: "گەیەندرا" },
} as const satisfies Record<TimelineStage, { en: string; ar: string; ku: string }>;

const STAGE_ICON: Record<CustomerOrderStage, string> = {
  placed: "receipt_long",
  awaiting_confirmation: "chat",
  confirmed: "check_circle",
  shipped: "local_shipping",
  delivered: "task_alt",
  no_response: "phone_missed",
  on_hold: "pause_circle",
  returning: "undo",
  pickup: "undo",
  refunded: "payments",
  cancelled: "cancel",
};

/** Tone of the status banner: moving, arrived, needs the shopper, or over. */
type Tone = "progress" | "positive" | "attention" | "stopped";

const TONE: Record<CustomerOrderStage, Tone> = {
  placed: "progress",
  awaiting_confirmation: "attention",
  confirmed: "progress",
  shipped: "progress",
  delivered: "positive",
  no_response: "attention",
  on_hold: "attention",
  returning: "attention",
  pickup: "progress",
  refunded: "positive",
  cancelled: "stopped",
};

const HERO_BG: Record<Tone, string> = {
  progress: "color-mix(in srgb, var(--bk-accent, #ffd84a) 16%, transparent)",
  positive: "color-mix(in srgb, var(--bk-success, #7cf0bd) 18%, transparent)",
  attention: "color-mix(in srgb, var(--bk-primary, #ff5a8a) 14%, transparent)",
  stopped: "color-mix(in srgb, var(--bk-ink, #1a1a1a) 8%, transparent)",
};

/** Chrome strings. Every entry carries Sorani — _kurdish-coverage.test.ts fails the build otherwise. */
const STRINGS = {
  intro: {
    en: "Enter the phone number you ordered with. The order number is optional.",
    ar: "اكتب رقم الموبايل اللي طلبت بيه. رقم الطلب اختياري.",
    ku: "ئەو ژمارە مۆبایلەی پێی داواکاریت کردووە بنووسە. ژمارەی داواکاری ئارەزوومەندانەیە.",
  },
  phone: { en: "Phone number", ar: "رقم الموبايل", ku: "ژمارەی مۆبایل" },
  orderNumber: { en: "Order number", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  optional: { en: "optional", ar: "اختياري", ku: "ئارەزوومەندانە" },
  yourOrders: { en: "Your latest orders", ar: "آخر طلباتك", ku: "دوایین داواکارییەکانت" },
  addNumber: { en: "Have the order number? Add it", ar: "عندك رقم الطلب؟ ضيفه", ku: "ژمارەی داواکاریت هەیە؟ زیادی بکە" },
  resultsFor: { en: "Orders for", ar: "طلبات الرقم", ku: "داواکارییەکانی ژمارە" },
  change: { en: "Change", ar: "غيّر", ku: "بیگۆڕە" },
  progress: { en: "Order progress", ar: "مراحل الطلب", ku: "قۆناغەکانی داواکاری" },
  askUs: { en: "Message us on WhatsApp", ar: "راسلنا واتساب", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  live: { en: "Updates by itself", ar: "تتجدّد وحدها", ku: "خۆی نوێ دەبێتەوە" },
  updated: { en: "Updated {time}", ar: "آخر تحديث {time}", ku: "دوایین نوێکردنەوە {time}" },
  /** Stands where the number would for an order found by phone alone. */
  placedOn: { en: "Ordered on", ar: "تاريخ الطلب", ku: "بەرواری داواکاری" },
  changed: {
    en: "Your order {number} changed: {title}",
    ar: "تغيّرت حالة طلبك {number}: {title}",
    ku: "دۆخی داواکاری {number} گۆڕا: {title}",
  },
  changedOne: {
    en: "Your order changed: {title}",
    ar: "تغيّرت حالة طلبك: {title}",
    ku: "دۆخی داواکارییەکەت گۆڕا: {title}",
  },
  /** The WhatsApp message when there is no number to send. */
  askAbout: { en: "Hi, I'm asking about my order", ar: "هلا، أسأل عن طلبي", ku: "سڵاو، دەربارەی داواکارییەکەم دەپرسم" },
  find: { en: "Find order", ar: "دوّر على طلبك", ku: "داواکاری بدۆزەرەوە" },
  searching: { en: "Searching…", ar: "دا ندوّر…", ku: "گەڕان…" },
  order: { en: "Order", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  phoneAlone: { en: "Search with the phone alone", ar: "دوّر بالموبايل وحده", ku: "تەنها بە مۆبایل بگەڕێ" },
  lastFive: {
    en: "These are the last five orders of this number. For an older one, add its order number.",
    ar: "هاي آخر خمس طلبات بهذا الموبايل. للأقدم، ضيف رقم الطلب.",
    ku: "ئەمانە دوایین پێنج داواکاریی ئەم ژمارەیەن. بۆ کۆنتر، ژمارەی داواکاری زیاد بکە.",
  },
  // One message per failure class so the shopper knows what to change.
  errInvalid: {
    en: "Check the phone number, then try again.",
    ar: "تأكّد من رقم الموبايل وجرّب مرة ثانية.",
    ku: "ژمارەی مۆبایل بپشکنە، پاشان دووبارە هەوڵ بدەرەوە.",
  },
  errNotFound: {
    en: "No order matches those details.",
    ar: "ماكو طلب بهاي المعلومات.",
    ku: "هیچ داواکارییەک بەم زانیارییانە نەدۆزرایەوە.",
  },
  errPair: {
    en: "This phone has no order with that number.",
    ar: "ماكو طلب بهذا الرقم على هذا الموبايل.",
    ku: "ئەم مۆبایلە هیچ داواکارییەکی بەو ژمارەیە نییە.",
  },
  errRate: {
    en: "Too many tries. Wait a few minutes, then try again.",
    ar: "جرّبت هواية مرات. انتظر كم دقيقة وجرّب مرة ثانية.",
    ku: "هەوڵدانی زۆر. چەند خولەکێک چاوەڕێ بکە، پاشان دووبارە هەوڵ بدەرەوە.",
  },
  // The day's wrong guesses for this phone or address are used up: minutes
  // of waiting will not help.
  errRateDay: {
    en: "Too many tries today. Try again tomorrow.",
    ar: "جرّبت هواية مرات اليوم. جرّب مرة ثانية باجر.",
    ku: "هەوڵدانی زۆر بۆ ئەمڕۆ. سبەی دووبارە هەوڵ بدەرەوە.",
  },
  errServer: {
    en: "We couldn't connect. Try again in a moment.",
    ar: "ما كدرنا نتصل. جرّب مرة ثانية بعد شوية.",
    ku: "نەتوانرا پەیوەندی بە ڕاژەکار بکرێت. دوای کەمێک دووبارە هەوڵ بدەرەوە.",
  },
} as const;

/** pair: no order of that number with that phone; rate: a ten-minute bucket;
 *  rate_day: a wait of over an hour, the day's wrong guesses. */
export type LookupError = "invalid" | "not_found" | "pair" | "rate" | "rate_day" | "server";

const ERROR_STRING: Record<LookupError, { en: string; ar: string; ku: string }> = {
  invalid: STRINGS.errInvalid,
  not_found: STRINGS.errNotFound,
  pair: STRINGS.errPair,
  rate: STRINGS.errRate,
  rate_day: STRINGS.errRateDay,
  server: STRINGS.errServer,
};

/** The line the shopper reads for a failed lookup. */
export function lookupErrorText(error: LookupError, locale: LocaleCode): string {
  return resolveI18n(ERROR_STRING[error], locale);
}

export interface OrderResult {
  order_number: string;
  /** Coarse bucket from older lookups; `stage` wins when present. */
  status: string;
  stage?: string;
  customer_name?: string;
  governorate?: string;
  review_product_slug?: string;
  /** The platform logged this order's WhatsApp confirmation as sent.
   *  Absent from an older lookup, which reads as not sent. */
  confirmation_sent?: boolean;
  /** Which way cash goes at the door. Absent when the order was not read,
   *  which reads as cash to collect, as nearly every order here is. */
  door_cash?: DoorCash;
  /** A return order: it has no road from the shop to the customer, and no
   *  page of its own to open (/my-order). */
  is_return?: boolean;
}

/** One row of a phone-only lookup: masked, nothing that names the buyer. */
export interface PhoneOrder {
  /** Dots, never a digit: a number plus the phone is the loyalty proof, so
   *  a phone alone never gets one back (MASKED_ORDER_NUMBER in the route). */
  order_number: string;
  stage: string;
  /** ISO timestamp the order was placed. */
  placed_at: string;
  item_count: number;
  /** These as on OrderResult. */
  confirmation_sent?: boolean;
  door_cash?: DoorCash;
  is_return?: boolean;
}

/** A successful lookup: one order (phone + number) or a phone's list. */
export type LookupResult =
  | { kind: "single"; order: OrderResult }
  | { kind: "list"; orders: [PhoneOrder, ...PhoneOrder[]] };

/** Stages an order never leaves; once every order shown is in one, the
 *  live refresh stops. */
const FINAL_STAGES: ReadonlySet<CustomerOrderStage> = new Set(["delivered", "cancelled", "refunded"]);

/** Live refresh period. The lookup API allows 10 tries per phone per 10
 *  minutes; one every two minutes leaves the shopper five of their own. */
const LIVE_REFRESH_MS = 120_000;

/** A phone alone lists its latest orders, at most this many
 *  (lookup_orders_by_phone). */
const PHONE_LIST_MAX = 5;

/** A list row as the panel's order: its stage, and what decides the words
 *  for it, are all it carries. */
export function phoneOrderAsResult({ order_number, stage, confirmation_sent, door_cash, is_return }: PhoneOrder): OrderResult {
  return { order_number, status: stage, stage, confirmation_sent, door_cash, is_return };
}

/** The number a shopper may read: null for the dots a phone alone gets. */
function readableNumber(orderNumber: string): string | null {
  return orderNumber.startsWith("•") ? null : orderNumber;
}

/** A list row's identity. The number is masked, so two orders can share
 *  it; the placement time tells them apart. */
export function phoneRowKey(row: PhoneOrder): string {
  return `${row.placed_at}|${row.order_number}`;
}

/** The order a phone's answer opens on: the latest one still on its way,
 *  else the latest. */
export function orderToShow(orders: readonly [PhoneOrder, ...PhoneOrder[]]): PhoneOrder {
  return orders.find((row) => !FINAL_STAGES.has(coerceStage(row.stage))) ?? orders[0];
}

/** Every order the result shows, as panel orders, by identity. */
function keyedOrders(result: LookupResult): [string, OrderResult][] {
  return result.kind === "single"
    ? [[result.order.order_number, result.order]]
    : result.orders.map((row) => [phoneRowKey(row), phoneOrderAsResult(row)]);
}

function ordersOf(result: LookupResult): OrderResult[] {
  return keyedOrders(result).map(([, order]) => order);
}

/** True while any order shown can still move. */
export function isLive(result: LookupResult | null): boolean {
  return result !== null && ordersOf(result).some((o) => !FINAL_STAGES.has(stageOf(o)));
}

/** The first order whose stage differs between two answers, as it is now. */
export function firstStageChange(before: LookupResult, after: LookupResult): OrderResult | null {
  const was = new Map(keyedOrders(before).map(([key, o]) => [key, stageOf(o)]));
  const changed = keyedOrders(after).find(([key, o]) => {
    const prev = was.get(key);
    return prev !== undefined && prev !== stageOf(o);
  });
  return changed ? changed[1] : null;
}

/** Parse the API's 200 body into a result; null when it is neither shape. */
export function parseLookup(body: unknown): LookupResult | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as { orders?: unknown; order_number?: unknown; status?: unknown };
  if (Array.isArray(b.orders)) {
    const orders = b.orders.filter(
      (r): r is PhoneOrder =>
        typeof r === "object" &&
        r !== null &&
        typeof (r as PhoneOrder).order_number === "string" &&
        typeof (r as PhoneOrder).stage === "string" &&
        typeof (r as PhoneOrder).placed_at === "string" &&
        typeof (r as PhoneOrder).item_count === "number",
    );
    const [first, ...rest] = orders;
    return first ? { kind: "list", orders: [first, ...rest] } : null;
  }
  if (typeof b.order_number === "string" && typeof b.status === "string") {
    return { kind: "single", order: body as OrderResult };
  }
  return null;
}

/** The customer stage for a result: the RPC's `stage` when it sends one,
 *  otherwise derived from the coarse bucket (which is itself a stage name). */
export function stageOf(order: OrderResult): CustomerOrderStage {
  return coerceStage(order.stage ?? order.status);
}

/** The store's words for where this order is: the merchant's copy over the
 *  shipped lines, through the channels the store has, naming WhatsApp only
 *  for an order whose confirmation the platform sent, and cash only for one
 *  that has some to pay or to get back. */
export function orderNarrative(
  order: OrderResult,
  locale: LocaleCode,
  narratives: Partial<Record<CustomerOrderStage, OrderStatusNarrative>> | null,
  channels: Pick<TrackerChannels, "call" | "whatsapp">,
): ResolvedNarrative {
  return resolveNarrative(stageOf(order), locale, narratives, {
    ...channels,
    confirmationSent: order.confirmation_sent === true,
    doorCash: order.door_cash ?? "collect",
  });
}

/** Past this wait a 429 is not a ten-minute bucket (at most 600 seconds)
 *  but the day's budget of wrong order-number guesses for this phone or
 *  address, which refills a day after it was first spent. */
const LONG_WAIT_SECONDS = 3600;

/** What went wrong, from the API's status and, on a 429, its Retry-After
 *  (whole seconds, as /api/orders/lookup sends it). */
export function classifyLookupFailure(status: number, retryAfter: string | null): LookupError {
  if (status === 400) return "invalid";
  if (status === 404) return "not_found";
  if (status === 429) {
    const wait = Number(retryAfter);
    return Number.isFinite(wait) && wait > LONG_WAIT_SECONDS ? "rate_day" : "rate";
  }
  return "server";
}

/** sessionStorage key the lookup form uses to hand over the phone. */
const TRACK_PHONE_KEY = "sch:track:phone";

export interface LookupQuery {
  phone: string;
  /** Null = phone-only lookup. */
  orderNumber: string | null;
}

export type LookupOutcome =
  | { ok: true; result: LookupResult }
  /** `waitSeconds`: how long a 429 asks to wait. */
  | { ok: false; error: LookupError; waitSeconds?: number };

export async function requestLookup(tenantId: string, q: LookupQuery, openPage = false): Promise<LookupOutcome> {
  try {
    // SEC: POST, not GET. A query string carrying the customer's phone is
    // written to edge access logs and to any referrer sent onward. The body
    // is not.
    const res = await fetch("/api/orders/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tenant_id: tenantId,
        phone: q.phone,
        ...(q.orderNumber ? { order_number: q.orderNumber } : {}),
        // Also lets this browser read the order's own page (/my-order).
        ...(openPage ? { open_page: true } : {}),
      }),
    });
    if (!res.ok) {
      const retryAfter = res.headers.get("Retry-After");
      const error = classifyLookupFailure(res.status, retryAfter);
      const wait = Number(retryAfter);
      return {
        ok: false,
        error: error === "not_found" && q.orderNumber ? "pair" : error,
        ...(res.status === 429 && wait > 0 ? { waitSeconds: wait } : {}),
      };
    }
    const result = parseLookup(await res.json());
    return result ? { ok: true, result } : { ok: false, error: "server" };
  } catch {
    // Offline / DNS / aborted — nothing the shopper typed is wrong.
    return { ok: false, error: "server" };
  }
}

/** «30 تشرين الأول» — the day an order was placed, with its time when the
 *  phone has another order of that day. */
function placedText(row: PhoneOrder, among: readonly PhoneOrder[], locale: LocaleCode): string {
  const day = (r: PhoneOrder) => {
    const at = new Date(r.placed_at);
    return Number.isNaN(at.getTime()) ? "" : dateText(at, locale, "date");
  };
  const own = day(row);
  if (!own || !among.some((other) => other !== row && day(other) === own)) return own;
  return `${own}${locale === "en" ? "," : "،"} ${clockText(new Date(row.placed_at), locale)}`;
}

export function OrderTrackerRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const locale: LocaleCode = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);

  // Contact numbers and the merchant's per-stage copy both come from the
  // tenant — nothing here is hardcoded to any store.
  const tenant = ctx.tenant as { store_config_v2?: Pick<StoreConfigV2, "commerce"> | null };
  const whatsapp = resolveTenantWhatsapp(ctx.tenant);
  const phone_number = resolveTrackerContact(ctx.tenant);
  const narratives = tenant.store_config_v2?.commerce?.order_status_narratives ?? null;
  const narrative = (o: OrderResult): ResolvedNarrative =>
    orderNarrative(o, locale, narratives, { call: phone_number, whatsapp });
  const errorId = useId();
  const [phone, setPhone] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  /** The order-number field is folded until asked for: the phone is enough. */
  const [numberOpen, setNumberOpen] = useState(false);
  /** The shopper asked for the form again while an answer is on screen. */
  const [editing, setEditing] = useState(false);
  const resultTopRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">(
    "idle",
  );
  const [error, setError] = useState<LookupError | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  /** The order picked from a phone's list; null = the latest. */
  const [selected, setSelected] = useState<string | null>(null);
  /** The query behind `result`, re-asked by the live refresh. */
  const [query, setQuery] = useState<LookupQuery | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  /** The last live refresh failed: on screen is the answer before it. */
  const [stale, setStale] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const phoneRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<LookupResult | null>(null);
  resultRef.current = result;
  const tenantId = ctx.tenant.id;

  const search = useCallback(
    async (q: LookupQuery) => {
      setStatus("loading");
      setError(null);
      setResult(null);
      setSelected(null);
      setAnnouncement("");
      const outcome = await requestLookup(tenantId, q);
      if (!outcome.ok) {
        setError(outcome.error);
        setStatus("error");
        setQuery(null);
        return;
      }
      setResult(outcome.result);
      // Kept by name: when it arrives during a refresh, it stays on screen.
      if (outcome.result.kind === "list") setSelected(phoneRowKey(orderToShow(outcome.result.orders)));
      setQuery(q);
      setStale(false);
      setUpdatedAt(Date.now());
      setEditing(false);
      setStatus("ok");
    },
    [tenantId],
  );

  // Prefill from the URL (`?order=`) and from sessionStorage (the phone).
  //
  // SEC: the phone is deliberately NOT read from the URL as the primary path.
  // This page mounts the tenant's ad pixels, and the Meta pixel reports the
  // full document location in `dl` — so anything in the query string reaches
  // Meta alongside the visitor's `fbp` cookie, and is written to edge logs.
  // `track_order_lookup` hands the phone over in sessionStorage instead.
  //
  // A legacy `?phone=` is still honoured, because links sent to customers
  // before this change exist in the wild and should not simply break — but it
  // is stripped from the address bar immediately so it is not carried into any
  // onward navigation, and it is never re-emitted.
  //
  // A handed-over phone was typed by the shopper on the page before, with a
  // "track" press: the lookup runs at once instead of asking for a second one.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const orderParam = params.get("order")?.trim() || null;
    if (orderParam) {
      setOrderNumber(orderParam);
      setNumberOpen(true);
    }

    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(TRACK_PHONE_KEY);
      if (stored) window.sessionStorage.removeItem(TRACK_PHONE_KEY);
    } catch {
      // Private browsing — fall through to the legacy param, then the form.
    }

    const legacy = params.get("phone");
    if (legacy) {
      params.delete("phone");
      const qs = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${qs ? `?${qs}` : ""}`,
      );
    }

    const resolved = stored ?? legacy;
    if (resolved) {
      setPhone(resolved);
      if (isValidIraqiMobile(resolved)) void search({ phone: resolved, orderNumber: orderParam });
      return;
    }
    // The phone this browser last ordered with, for the shopper to press or change.
    const known = readCustomerMemory(tenantId)?.phone;
    if (known) setPhone((typed) => typed || known);
  }, [search, tenantId]);

  // The answer replaces the form, and the pressed button with it: focus moves
  // to the answer so a keyboard or a screen reader is not left on nothing.
  const answered = status === "ok" && !editing;
  useEffect(() => {
    if (answered) resultTopRef.current?.focus({ preventScroll: true });
  }, [answered]);

  // Live refresh. Quiet: a failed refresh keeps what is on screen (the last
  // good answer is still true enough) and the next one tries again.
  const live = status === "ok" && isLive(result);
  useEffect(() => {
    if (!live || !query) return;
    let cancelled = false;
    let lastRun = Date.now();
    let failed = false;
    let notBefore = 0;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || Date.now() < notBefore) return;
      lastRun = Date.now();
      const outcome = await requestLookup(tenantId, query);
      if (cancelled) return;
      failed = !outcome.ok;
      setStale(failed);
      if (!outcome.ok) {
        notBefore = Date.now() + (outcome.waitSeconds ?? 0) * 1000;
        return;
      }
      const before = resultRef.current;
      const changed = before ? firstStageChange(before, outcome.result) : null;
      if (changed) {
        const title = orderNarrative(changed, locale, narratives, { call: phone_number, whatsapp }).title;
        const number = readableNumber(changed.order_number);
        setAnnouncement(
          (number
            ? resolveI18n(STRINGS.changed, locale).replace("{number}", number)
            : resolveI18n(STRINGS.changedOne, locale)
          ).replace("{title}", title),
        );
      }
      setResult(outcome.result);
      setUpdatedAt(Date.now());
    };
    const timer = window.setInterval(() => void refresh(), LIVE_REFRESH_MS);
    // Back on the tab after a while: refresh now rather than at the next tick.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRun >= LIVE_REFRESH_MS / 2) {
        void refresh();
      }
    };
    const onOnline = () => {
      if (failed) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [live, query, tenantId, locale, narratives, phone_number, whatsapp]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "loading") return;
    // The API's own 400 covers this, but validating first spares a round trip
    // and gives the shopper the "check your inputs" message instantly.
    if (!isValidIraqiMobile(phone)) {
      setError("invalid");
      setStatus("error");
      phoneRef.current?.focus();
      return;
    }
    void search({ phone, orderNumber: orderNumber.trim() || null });
  }

  const listed: readonly PhoneOrder[] = result?.kind === "list" ? result.orders : [];
  const shownRow: PhoneOrder | null = listed.find((o) => phoneRowKey(o) === selected) ?? listed[0] ?? null;
  const shown: OrderResult | null = result
    ? result.kind === "single"
      ? result.order
      : shownRow && phoneOrderAsResult(shownRow)
    : null;

  const rtl = readsRtl(locale);
  const fieldStyle: React.CSSProperties = {
    backgroundColor: "var(--bk-surface, #ffffff)",
    border: FIELD_BORDER,
    borderRadius: "var(--bk-radius-input, 0.75rem)",
    color: "var(--bk-ink, #1a1a1a)",
  };
  const fieldCls =
    "min-h-14 w-full px-4 font-bk-body text-lg tabular-nums placeholder:text-bk-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus";
  const labelCls = cn(SOFT_LABEL, readingTextClass(locale));
  const loading = status === "loading";

  /** The panel's own button is the page's main one: the order waits for it. */
  const asksShopper = (order: OrderResult, { stage, cta }: ResolvedNarrative): boolean =>
    TONE[stage] === "attention" && cta != null && ctaHref(cta, order, whatsapp, phone_number, locale) !== null;

  const pickOrder = (rowKey: string) => {
    setSelected(rowKey);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultTopRef.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  };

  return (
    <section className="px-4 py-bk-section-dense">
      <div className={cn("mx-auto max-w-xl text-bk-ink", readingTextClass(locale))}>
        <CenteredSectionHeader
          // On /track this is the page heading; on checkout_success the
          // confirmation owns the h1.
          as={ctx.runtime.page_id === "track" ? "h1" : "h2"}
          align="reading"
          locale={locale}
          title={heading}
          titleField="heading_i18n"
          // The answer is the big thing on the page once it is here.
          size={answered ? "h3" : undefined}
          subtitle={answered ? undefined : resolveI18n(STRINGS.intro, locale)}
          className="mb-bk-md"
        />

        {!answered && (
          <>
            <EarlyForm onSubmit={onSubmit} className={cn(SOFT_CARD, "space-y-bk-sm p-4 sm:p-6")} noValidate>
              <label className="block">
                <span className={labelCls}>{resolveI18n(STRINGS.phone, locale)}</span>
                <input
                  ref={phoneRef}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  placeholder="0770 000 0000"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (error === "invalid" && isValidIraqiMobile(e.target.value)) {
                      setError(null);
                      setStatus("idle");
                    }
                  }}
                  className={fieldCls}
                  style={error === "invalid" ? { ...fieldStyle, border: "2px solid var(--bk-danger, #c62828)" } : fieldStyle}
                  required
                  aria-invalid={error === "invalid" || undefined}
                  aria-describedby={error ? errorId : undefined}
                />
              </label>
              {numberOpen ? (
                <label className="block">
                  <span className={labelCls}>
                    {resolveI18n(STRINGS.orderNumber, locale)}{" "}
                    <span className="font-normal">({resolveI18n(STRINGS.optional, locale)})</span>
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    dir="ltr"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className={fieldCls}
                    style={fieldStyle}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => setNumberOpen(true)}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-1 font-bk-body text-sm font-bold text-bk-ink",
                    readingRowClass(locale),
                  )}
                >
                  <MaterialIcon name="add" className="!text-xl" />
                  {resolveI18n(STRINGS.addNumber, locale)}
                </button>
              )}
              {status === "error" && error && (
                <p
                  id={errorId}
                  role="alert"
                  className={cn("flex items-start gap-1.5 font-bk-body text-sm font-bold text-bk-danger", readingRowClass(locale))}
                >
                  <MaterialIcon name="error" className="shrink-0 !text-xl" />
                  <bdi className={readingTextClass(locale)}>{lookupErrorText(error, locale)}</bdi>
                </p>
              )}
              {status === "error" && error === "pair" && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderNumber("");
                    setNumberOpen(false);
                    void search({ phone, orderNumber: null });
                  }}
                  className={SOFT_QUIET}
                >
                  <bdi>{resolveI18n(STRINGS.phoneAlone, locale)}</bdi>
                </button>
              )}
              {/* Stays focusable while pending so focus isn't dropped mid-submit. */}
              <button
                type="submit"
                className={SOFT_PRIMARY}
                aria-busy={loading || undefined}
                aria-disabled={loading || undefined}
              >
                <SoftPrimaryBody
                  label={resolveI18n(loading ? STRINGS.searching : STRINGS.find, locale)}
                  rtl={rtl}
                  busy={loading}
                />
              </button>
            </EarlyForm>
            {/* A lookup that found nothing still leads to a person. */}
            {status === "error" && error !== "invalid" && whatsapp && (
              <div className="mt-bk-sm">
                <SoftWhatsappLink
                  href={`https://wa.me/${whatsappDigits(whatsapp)}`}
                  label={resolveI18n(STRINGS.askUs, locale)}
                  rtl={rtl}
                />
              </div>
            )}
          </>
        )}

        {/* Polite: a stage that changes during a live refresh is read out
            once; the visible panel below already shows it. */}
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>

        {result && shown && answered && (
          <div ref={resultTopRef} tabIndex={-1} className="scroll-mt-24 outline-none">
            <OrderStatusPanel
              // A picked order draws its own road again.
              key={shownRow ? phoneRowKey(shownRow) : shown.order_number}
              order={shown}
              narrative={narrative(shown)}
              showTimeline={props.show_timeline}
              locale={locale}
              whatsapp={whatsapp}
              phone={phone_number}
              row={shownRow}
              among={listed}
              road={tenant.store_config_v2?.commerce}
            />
            {result.kind === "single" && query?.orderNumber && !shown.is_return && (
              <OpenOrderPage
                locale={locale}
                quiet={asksShopper(shown, narrative(shown))}
                letIn={async () => {
                  const outcome = await requestLookup(tenantId, query, true);
                  return outcome.ok ? null : lookupErrorText(outcome.error, locale);
                }}
              />
            )}
            {updatedAt !== null && (
              <p
                data-tracker-live={live && !stale ? "on" : "off"}
                className={cn(
                  "mt-bk-sm flex items-center justify-center gap-2 font-bk-body text-xs tabular-nums text-bk-ink-soft",
                  readingRowClass(locale),
                )}
              >
                {live && !stale && (
                  <span aria-hidden="true" className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-bk-success opacity-75 motion-safe:animate-ping" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-bk-success" />
                  </span>
                )}
                <bdi>
                  {live && !stale ? `${resolveI18n(STRINGS.live, locale)} · ` : ""}
                  {resolveI18n(STRINGS.updated, locale).replace("{time}", clockText(new Date(updatedAt), locale))}
                </bdi>
              </p>
            )}
            {listed.length > 1 && (
              <PhoneOrderList
                orders={listed}
                selected={shownRow ? phoneRowKey(shownRow) : ""}
                onSelect={pickOrder}
                locale={locale}
                titleOf={(row) => narrative(phoneOrderAsResult(row)).title}
              />
            )}
            <div
              className={cn(
                "mt-bk-md flex items-center justify-between gap-3 border-t-bk border-bk-divider pt-2 font-bk-body text-sm",
                readingRowClass(locale),
              )}
            >
              <span className={cn("flex min-w-0 flex-wrap gap-x-1.5 text-bk-ink-soft", readingRowClass(locale))}>
                <span>{resolveI18n(STRINGS.resultsFor, locale)}</span>
                <bdi className="tabular-nums text-bk-ink">{formatIraqiPhoneDisplay(query?.phone ?? "")}</bdi>
              </span>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="min-h-11 min-w-11 shrink-0 px-2 font-bold text-bk-ink underline underline-offset-4"
              >
                {resolveI18n(STRINGS.change, locale)}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** «30 تشرين الأول · قطعتين», each part isolated (bdi) so the day keeps its
 *  digits on the right side in the LTR document. */
function RowFacts({ row, among, locale }: { row: PhoneOrder; among: readonly PhoneOrder[]; locale: LocaleCode }) {
  const placed = placedText(row, among, locale);
  return (
    <span className={cn("flex flex-wrap gap-x-1.5", readingRowClass(locale))}>
      {placed && (
        <>
          <bdi>{placed}</bdi>
          <span aria-hidden="true">·</span>
        </>
      )}
      <bdi>{formatPieces(row.item_count, locale)}</bdi>
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* A phone's latest orders — pure                                        */
/* ─────────────────────────────────────────────────────────────────── */

export function PhoneOrderList({
  orders,
  selected,
  onSelect,
  locale,
  titleOf,
}: {
  orders: readonly PhoneOrder[];
  /** The row (phoneRowKey) the panel above shows. */
  selected: string;
  onSelect: (rowKey: string) => void;
  locale: LocaleCode;
  /** The merchant's short title for a row's stage. */
  titleOf: (row: PhoneOrder) => string;
}) {
  return (
    <div className="mt-bk-lg">
      <h3 className={cn("mb-bk-xs font-bk-display text-lg font-black text-bk-ink", readingTextClass(locale))}>
        {resolveI18n(STRINGS.yourOrders, locale)}
      </h3>
      <ul className="space-y-2" data-tracker-orders="">
        {orders.map((row) => {
          const key = phoneRowKey(row);
          const current = key === selected;
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onSelect(key)}
                aria-pressed={current}
                data-tracker-order=""
                className={cn(
                  "flex min-h-16 w-full items-center gap-3 rounded-bk-input border-bk px-3 py-2 transition-[transform,border-color,background-color] duration-bk-fast active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus motion-reduce:transition-none",
                  current ? "border-bk-ink bg-bk-surface-alt" : "border-bk-divider bg-bk-surface",
                  readingRowClass(locale),
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-bk-pill",
                    current ? "bg-bk-ink text-bk-surface" : "bg-bk-surface-alt text-bk-ink",
                  )}
                >
                  <MaterialIcon name={STAGE_ICON[coerceStage(row.stage)]} className="!text-xl" />
                </span>
                <span className={cn("flex min-w-0 flex-1 flex-col", readingTextClass(locale))}>
                  <bdi className="break-words font-bk-body text-[15px] font-bold leading-snug text-bk-ink">{titleOf(row)}</bdi>
                  <span className="font-bk-body text-xs tabular-nums text-bk-ink-soft">
                    <RowFacts row={row} among={orders} locale={locale} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {orders.length >= PHONE_LIST_MAX && (
        <p className={cn("mt-2 font-bk-body text-xs text-bk-ink-soft text-pretty", readingTextClass(locale))}>
          <bdi>{resolveI18n(STRINGS.lastFive, locale)}</bdi>
        </p>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Status panel — pure, so it can be rendered statically in tests       */
/* ─────────────────────────────────────────────────────────────────── */

function ctaHref(
  cta: NonNullable<ResolvedNarrative["cta"]>,
  order: OrderResult,
  whatsapp: string | null,
  phone: string | null,
  locale: LocaleCode,
): string | null {
  switch (cta.kind) {
    case "whatsapp": {
      if (!whatsapp) return null;
      const msg = readableNumber(order.order_number) ?? resolveI18n(STRINGS.askAbout, locale);
      return `https://wa.me/${whatsappDigits(whatsapp)}?text=${encodeURIComponent(msg)}`;
    }
    case "phone":
      return phone ? `tel:${phone.replace(/\s+/g, "")}` : null;
    case "review":
      // A review needs a product to review. Without one there is no honest
      // target, and a button that leads nowhere is dropped.
      return order.review_product_slug
        ? `/products/${encodeURIComponent(order.review_product_slug)}#reviews`
        : null;
    case "reorder":
      return order.review_product_slug
        ? `/products/${encodeURIComponent(order.review_product_slug)}`
        : "/products";
    case "link":
      return safeLinkTarget(cta.value);
  }
}

/** A merchant `link` CTA may only point at a same-site path or an http(s)
 *  URL. Anything else (`javascript:`, `data:`, a protocol-relative `//host`)
 *  is dropped rather than rendered as a live href on the storefront. */
export function safeLinkTarget(value: string | null | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  if (v.startsWith("/")) return v.startsWith("//") || v.startsWith("/\\") ? null : v;
  return /^https?:\/\//i.test(v) ? v : null;
}

/** The stage's one button, wearing the mark of what it opens. */
function StageAction({
  cta,
  href,
  loud,
  locale,
}: {
  cta: NonNullable<ResolvedNarrative["cta"]>;
  href: string;
  /** The order waits for the shopper: the page's main button. */
  loud: boolean;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const mark =
    cta.kind === "whatsapp" ? (
      <WhatsAppIcon shadow={false} className={cn("h-6 w-6", !loud && "text-bk-success-mark")} />
    ) : cta.kind === "phone" ? (
      <MaterialIcon name="call" className="!text-xl" />
    ) : null;
  const className = loud ? SOFT_PRIMARY : cn(SOFT_QUIET, readingRowClass(locale));
  const body = loud ? (
    <SoftPrimaryBody label={cta.label} rtl={rtl} mark={mark} />
  ) : (
    <>
      {mark}
      <bdi>{cta.label}</bdi>
    </>
  );
  if (href.startsWith("/")) {
    return (
      <StoreLink href={href} className={className}>
        {body}
      </StoreLink>
    );
  }
  return (
    <a href={href} className={className} {...(href.startsWith("tel:") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>
      {body}
    </a>
  );
}

export function OrderStatusPanel({
  order,
  narrative,
  showTimeline,
  locale,
  whatsapp,
  phone,
  row = null,
  among = [],
  road,
}: {
  order: OrderResult;
  narrative: ResolvedNarrative;
  showTimeline: boolean;
  locale: LocaleCode;
  whatsapp: string | null;
  phone: string | null;
  /** The order as a phone alone finds it: its day and pieces, no number. */
  row?: PhoneOrder | null;
  /** The phone's other orders, which its day must be told apart from. */
  among?: readonly PhoneOrder[];
  /** The road notices in force (withRoadNow), for an order still to arrive. */
  road?: PromiseSettings;
}) {
  const rtl = readsRtl(locale);
  const stage = narrative.stage;
  const tone = TONE[stage];
  const onPath = narrative.timeline_index >= 0;
  const href = narrative.cta ? ctaHref(narrative.cta, order, whatsapp, phone, locale) : null;
  const reached = onPath ? narrative.timeline_index : reachedBeforeLeaving(stage);
  const buyer = order.customer_name
    ? `${order.customer_name}${order.governorate ? ` — ${governorateLabel(order.governorate, locale)}` : ""}`
    : null;
  const number = readableNumber(order.order_number);
  const day = row ? placedText(row, among, locale) : null;
  const named = number ? { label: STRINGS.order, value: number } : day ? { label: STRINGS.placedOn, value: day } : null;
  const beside = buyer ?? (row ? formatPieces(row.item_count, locale) : null);

  return (
    <article
      data-stage={stage}
      className={cn("overflow-hidden rounded-bk-card bg-bk-surface-alt text-bk-ink", readingTextClass(locale))}
    >
      {/* The merchant's own words for where this order is and what happens
          next. Nothing invented: no ETA, no driver, no minutes. */}
      <div className="px-4 pb-5 pt-5 sm:px-6" style={{ backgroundColor: HERO_BG[tone] }}>
        <div className={cn("flex items-center gap-3", readingRowClass(locale))}>
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-bk-pill bg-bk-ink text-bk-surface"
          >
            <MaterialIcon name={STAGE_ICON[stage]} className="!text-3xl" />
          </span>
          <h3 className={cn("min-w-0 flex-1 break-words font-bk-display text-3xl font-black leading-tight text-balance", readingTextClass(locale))}>
            <bdi>{narrative.title}</bdi>
          </h3>
        </div>
        <p className="mt-3 font-bk-body text-base leading-relaxed text-pretty">
          <bdi>{narrative.body}</bdi>
        </p>
        {/* An order that is over has no road ahead of it, and a return's
            runs the other way. */}
        {showTimeline && !order.is_return && stage !== "cancelled" && stage !== "refunded" && (
          <OrderRoad reached={reached} current={onPath} locale={locale} />
        )}
      </div>

      <div className="space-y-4 px-4 py-4 sm:px-6">
        {onPath && stage !== "delivered" && (
          <RoadNotice settings={road} governorate={order.governorate} locale={locale} ordered />
        )}
        {narrative.next && (
          <p className="font-bk-body text-sm leading-relaxed text-bk-ink-soft text-pretty">
            <bdi>{narrative.next}</bdi>
          </p>
        )}
        {narrative.cta && href && (
          <StageAction cta={narrative.cta} href={href} loud={tone === "attention"} locale={locale} />
        )}
        <div className={cn("flex items-end justify-between gap-4 font-bk-body", readingRowClass(locale))}>
          {named && (
            <p className={cn("min-w-0", readingTextClass(locale))}>
              <span className="block text-xs text-bk-ink-soft">{resolveI18n(named.label, locale)}</span>
              <bdi className="break-words font-bk-display text-lg font-black tabular-nums">{named.value}</bdi>
            </p>
          )}
          {beside && (
            <bdi className={cn("min-w-0 break-words text-sm tabular-nums text-bk-ink-soft", rtl ? "text-left" : "text-right")}>
              {beside}
            </bdi>
          )}
        </div>
      </div>
    </article>
  );
}

/** The road from placed to delivered, starting at the reading edge. It is the
 *  happy path: an order that has left it (returning, on hold…) keeps the
 *  stops it reached and none is current; the words above already say what
 *  happened. */
function OrderRoad({ reached, current, locale }: { reached: number; current: boolean; locale: LocaleCode }) {
  const last = TIMELINE_STAGES.length - 1;
  const arrived = current && reached === last;
  return (
    <div className="relative mt-6">
      {/* From the centre of the first stop to the centre of the last. */}
      <span aria-hidden="true" className="absolute inset-x-[10%] top-4 h-1 overflow-hidden rounded-bk-pill bg-bk-ink/15">
        <span
          data-order-road=""
          className={cn(
            "absolute inset-0 bg-bk-ink transition-transform duration-bk-base ease-out motion-reduce:transition-none",
            readsRtl(locale) ? "origin-right" : "origin-left",
          )}
          style={{ transform: `scaleX(${Math.max(reached, 0) / last})` }}
        />
      </span>
      <ol
        className={cn("relative flex", readingRowClass(locale))}
        aria-label={resolveI18n(STRINGS.progress, locale)}
      >
        {TIMELINE_STAGES.map((step, i) => {
          const done = i <= reached;
          const isCurrent = current && i === reached;
          return (
            <li
              key={step}
              aria-current={isCurrent ? "step" : undefined}
              className="flex w-1/5 flex-col items-center gap-2 px-0.5 text-center"
            >
              <span
                className={cn(
                  "relative flex h-9 w-9 items-center justify-center rounded-bk-pill",
                  isCurrent && !arrived
                    ? "scale-110 bg-bk-primary text-bk-on-primary ring-4 ring-bk-primary/25"
                    : done
                      ? "bg-bk-ink text-bk-surface"
                      : "border-bk border-bk-ink/20 bg-bk-surface text-bk-ink-faint",
                )}
              >
                <MaterialIcon name={i < reached || arrived ? "check" : STAGE_ICON[step]} className="!text-xl" />
              </span>
              <span
                className={cn(
                  "font-bk-body text-xs leading-tight text-balance",
                  isCurrent ? "font-black text-bk-ink" : done ? "font-bold text-bk-ink" : "text-bk-ink-soft",
                )}
              >
                {resolveI18n(STAGE_STRINGS[step], locale)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** How far along the happy path an order got before leaving it: a COD
 *  refusal (returning) had been sent out; of the others only that they were
 *  placed is sure. */
function reachedBeforeLeaving(stage: CustomerOrderStage): number {
  return TIMELINE_STAGES.indexOf(stage === "returning" ? "shipped" : "placed");
}
