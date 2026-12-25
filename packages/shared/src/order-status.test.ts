import { describe, expect, it } from "vitest";
import {
  CUSTOMER_ORDER_STAGES,
  DEFAULT_NARRATIVES,
  STATUS_TO_STAGE,
  TIMELINE_STAGES,
  coerceStage,
  resolveNarrative,
  stageForReturn,
  stageForStatus,
  type ResolvedNarrative,
  type TrackerChannels,
} from "./order-status";

/** A store's ways in, as the tracker reads them. */
const NO_CHANNEL: TrackerChannels = { call: null, whatsapp: null, confirmationSent: false, doorCash: "collect" };
const CALL_ONLY: TrackerChannels = { ...NO_CHANNEL, call: "07701234567" };
const BOTH: TrackerChannels = { ...CALL_ONLY, whatsapp: "07701234567" };

const words = (r: ResolvedNarrative): string => [r.title, r.body, r.next ?? ""].join("\n");

/** Every status observed in production on 2026-09-10 (13). If ops add one,
 *  this list is where it must be mapped — an unmapped status silently
 *  shows the shopper "placed". */
const PRODUCTION_STATUSES = [
  "new", "pending_checkout", "contacted", "confirmed", "in_transit", "delivered",
  "completed", "no_response", "suspended", "cancelled", "rejected",
  "return_pending", "refund_delivered",
];

describe("stageForStatus", () => {
  it("maps every production status explicitly", () => {
    for (const s of PRODUCTION_STATUSES) {
      expect(STATUS_TO_STAGE[s], s).toBeDefined();
    }
  });

  it("agrees with the public lookup RPC's coarse buckets", () => {
    // lookup_order collapses to placed/confirmed/shipped/delivered. The TS
    // map must never put a status in a DIFFERENT happy-path bucket than the
    // SQL does; finer off-path stages are allowed on top.
    const rpc: Record<string, string> = {
      delivered: "delivered", completed: "delivered", refund_delivered: "delivered",
      in_transit: "shipped", confirmed: "confirmed", contacted: "confirmed",
    };
    expect(stageForStatus("in_transit")).toBe("shipped");
    expect(stageForStatus("confirmed")).toBe("confirmed");
    expect(["delivered"]).toContain(stageForStatus("delivered"));
    expect(["delivered"]).toContain(stageForStatus("completed"));
    // contacted is where the two differ on purpose: the RPC calls it
    // "confirmed"; the customer needs to know it is waiting on THEM.
    expect(rpc.contacted).toBe("confirmed");
    expect(stageForStatus("contacted")).toBe("awaiting_confirmation");
  });

  it("falls back to placed for anything unknown", () => {
    expect(stageForStatus("brand_new_ops_state")).toBe("placed");
    expect(stageForStatus(null)).toBe("placed");
    expect(stageForStatus("  ")).toBe("placed");
  });

  it("treats a COD refusal as returning, not cancelled", () => {
    // return_pending is the single largest bucket in production; the copy
    // must invite a redelivery, not close the door.
    expect(stageForStatus("return_pending")).toBe("returning");
  });
});

describe("stageForReturn", () => {
  it("never tells the customer of a return that a parcel is on its way to them", () => {
    for (const s of PRODUCTION_STATUSES) {
      expect(["pickup", "refunded", "no_response", "on_hold", "cancelled"], s).toContain(stageForReturn(s));
    }
  });

  it("sends the courier for the piece until the money is back", () => {
    for (const s of ["new", "contacted", "confirmed", "return_pending", "in_transit"]) expect(stageForReturn(s), s).toBe("pickup");
    expect(stageForReturn("refund_delivered")).toBe("refunded");
  });

  it("asks for the customer when the courier could not complete it", () => {
    expect(stageForReturn("rejected")).toBe("no_response");
    expect(stageForReturn("refund_failed")).toBe("no_response");
  });
});

describe("defaults", () => {
  it("ships copy for every stage, in Arabic first", () => {
    for (const stage of CUSTOMER_ORDER_STAGES) {
      const d = DEFAULT_NARRATIVES[stage];
      expect(d.title_i18n.ar, stage).toBeTruthy();
      expect(d.body_i18n.ar, stage).toBeTruthy();
    }
  });

  it("puts the timeline stages in flow order", () => {
    expect(TIMELINE_STAGES).toEqual(["placed", "awaiting_confirmation", "confirmed", "shipped", "delivered"]);
  });

  it("promises a placed order a confirmation on the shopper's number, by no named channel", () => {
    // A shop with WhatsApp auto-send confirms by WhatsApp, the others mostly
    // call: «راح يتصل بيك» was untrue for the first.
    const placed = DEFAULT_NARRATIVES.placed;
    const lines = [placed.body_i18n.ar, placed.body_i18n.en, placed.next_i18n?.ar, placed.next_i18n?.en].join("\n");
    expect(lines).not.toMatch(/يتصل بيك|اتصلنا بيك|will call you/i);
    expect(placed.body_i18n.ar).toBe("فريقنا راح يتواصل وياك على رقمك حتى يأكد الطلب والعنوان.");
  });
});

describe("resolveNarrative", () => {
  it("fills the tenant's number into {contact}", () => {
    const r = resolveNarrative("placed", "ar", undefined, { ...NO_CHANNEL, call: "0770 123 4567" });
    expect(r.next).toContain("0770 123 4567");
    expect(r.next).not.toContain("{contact}");
  });

  it("drops a line that needs a number the tenant has not set", () => {
    // Never render "Call us on {contact}" with a hole in it.
    const r = resolveNarrative("placed", "ar", undefined, NO_CHANNEL);
    expect(r.next).toBeNull();
  });

  it("drops a phone or WhatsApp button when there is no number to dial", () => {
    expect(resolveNarrative("placed", "ar", undefined, NO_CHANNEL).cta).toBeNull();
    expect(resolveNarrative("no_response", "ar", undefined, NO_CHANNEL).cta).toBeNull();
    // A review CTA needs no number and survives.
    expect(resolveNarrative("delivered", "ar", undefined, NO_CHANNEL).cta?.kind).toBe("review");
  });

  it("lets the merchant override one field without losing the rest", () => {
    const r = resolveNarrative(
      "confirmed", "ar",
      { confirmed: { title_i18n: { ar: "أكّدنا طلبك" } } },
      BOTH,
    );
    expect(r.title).toBe("أكّدنا طلبك");
    expect(r.body).toBe(DEFAULT_NARRATIVES.confirmed.body_i18n.ar);
  });

  it("lets the merchant swap the CTA", () => {
    const r = resolveNarrative(
      "delivered", "en",
      { delivered: { cta: { kind: "link", label_i18n: { en: "See your points" }, value: "/account" } } },
      NO_CHANNEL,
    );
    expect(r.cta).toEqual({ kind: "link", label: "See your points", value: "/account" });
  });

  it("falls back to the default when the merchant's override is empty for the locale", () => {
    const r = resolveNarrative("shipped", "en", { shipped: { title_i18n: { ar: "بالطريق" } } }, NO_CHANNEL);
    expect(r.title).toBe(DEFAULT_NARRATIVES.shipped.title_i18n.en);
  });

  it("reports the timeline position, or -1 off the happy path", () => {
    expect(resolveNarrative("shipped", "ar", undefined, NO_CHANNEL).timeline_index).toBe(3);
    expect(resolveNarrative("cancelled", "ar", undefined, NO_CHANNEL).timeline_index).toBe(-1);
  });
});

describe("resolveNarrative names a channel only when the shop used it", () => {
  // `contacted` is set by the WhatsApp bot when it sends AND by staff by
  // hand after a call (the merchant app labels it «تم الاتصال»); the 48h job
  // moves a bot-messaged order on to no_response without anyone calling.

  it("tells a contacted order the shop got in touch on the shopper's number, by no named channel", () => {
    for (const channels of [NO_CHANNEL, CALL_ONLY, BOTH]) {
      for (const locale of ["ar", "en"] as const) {
        const r = resolveNarrative("awaiting_confirmation", locale, undefined, channels);
        expect(words(r), `${locale} ${JSON.stringify(channels)}`).not.toMatch(/واتساب|whatsapp|رسالة|message/i);
      }
    }
    expect(resolveNarrative("awaiting_confirmation", "ar", undefined, NO_CHANNEL).body).toBe(
      "تواصلنا وياك على رقمك حتى نأكد الطلب. ردّ علينا حتى نكمل.",
    );
  });

  it("says a WhatsApp went out, with a button to confirm on it, once the send log shows the confirmation was sent", () => {
    const r = resolveNarrative("awaiting_confirmation", "ar", undefined, { ...BOTH, confirmationSent: true });
    expect(r.body).toBe("دزينالك رسالة على واتساب. أكّد الطلب حتى نكمل.");
    expect(r.next).toBe("ما لكيت الرسالة؟ تواصل ويانا على 07701234567.");
    expect(r.cta).toEqual({ kind: "whatsapp", label: "أكّد على واتساب", value: null });
  });

  it("leaves a store with no number no line that asks the shopper to write in", () => {
    for (const confirmationSent of [false, true]) {
      const r = resolveNarrative("awaiting_confirmation", "ar", undefined, { ...NO_CHANNEL, confirmationSent });
      expect(r.next, String(confirmationSent)).toBeNull();
      expect(r.cta, String(confirmationSent)).toBeNull();
      expect(words(r)).not.toContain("اكتبلنا");
    }
  });

  it("never tells an unanswered order the shop called", () => {
    for (const locale of ["ar", "en"] as const) {
      const r = resolveNarrative("no_response", locale, undefined, BOTH);
      expect(words(r), locale).not.toMatch(/نتصل|اتصلنا|اتصال|call|phoned/i);
    }
    const r = resolveNarrative("no_response", "ar", undefined, BOTH);
    expect([r.title, r.body]).toEqual(["ما كدرنا نوصلك", "طلبك محفوظ. راجعنا حتى نكمله."]);
  });

  it("offers its button through a channel the store has: WhatsApp, else a call, else none", () => {
    expect(resolveNarrative("no_response", "ar", undefined, BOTH).cta).toEqual({
      kind: "whatsapp",
      label: "راسلنا واتساب",
      value: null,
    });
    expect(resolveNarrative("no_response", "ar", undefined, CALL_ONLY).cta).toEqual({
      kind: "phone",
      label: "اتصل بينا",
      value: null,
    });
    expect(resolveNarrative("awaiting_confirmation", "en", undefined, CALL_ONLY).cta).toEqual({
      kind: "phone",
      label: "Call us",
      value: null,
    });
    expect(
      resolveNarrative("awaiting_confirmation", "ar", undefined, { ...CALL_ONLY, confirmationSent: true }).cta,
    ).toEqual({ kind: "phone", label: "اتصل بينا", value: null });
    for (const stage of ["awaiting_confirmation", "no_response", "on_hold", "returning", "pickup"] as const) {
      expect(resolveNarrative(stage, "ar", undefined, NO_CHANNEL).cta, stage).toBeNull();
    }
  });

  it("keeps a merchant's own WhatsApp button as written, and drops it in a store without WhatsApp", () => {
    const own = { no_response: { cta: { kind: "whatsapp" as const, label_i18n: { ar: "دزلنا" } } } };
    expect(resolveNarrative("no_response", "ar", own, BOTH).cta?.label).toBe("دزلنا");
    expect(resolveNarrative("no_response", "ar", own, CALL_ONLY).cta).toBeNull();
  });

  it("tells a held order it is held, and how to reach the shop, in the shopper's voice", () => {
    const held = resolveNarrative("on_hold", "ar", undefined, BOTH);
    expect(held.title).toBe("طلبك موقّف هسه");
    expect(held.body).toBe("تواصل ويانا حتى نشوف شنو صار.");
    expect(held.cta?.label).toBe("تواصل ويانا");
  });

  it("keeps a merchant's own words over either default", () => {
    const own = { awaiting_confirmation: { body_i18n: { ar: "ننتظر ردّك." } } };
    for (const confirmationSent of [false, true]) {
      expect(resolveNarrative("awaiting_confirmation", "ar", own, { ...BOTH, confirmationSent }).body).toBe("ننتظر ردّك.");
    }
  });
});

describe("resolveNarrative speaks of cash only when it changes hands", () => {
  const next = (stage: "shipped" | "pickup", doorCash: TrackerChannels["doorCash"]) =>
    resolveNarrative(stage, "ar", undefined, { ...BOTH, doorCash }).next;

  it("asks for cash on an order the courier collects it for, and not on a paid one", () => {
    expect(next("shipped", "collect")).toBe("تدفع نقداً عند الاستلام.");
    expect(next("shipped", "none")).toBeNull();
    // A replacement cheaper than the piece it replaces: the courier pays.
    expect(next("shipped", "pay")).toBeNull();
  });

  it("promises a return its money at the door only when the courier carries it", () => {
    expect(next("pickup", "pay")).toBe("من ياخذه يسلّمك فلوس الإرجاع نقداً.");
    expect(next("pickup", "none")).toBeNull();
    expect(next("pickup", "collect")).toBeNull();
  });

  it("keeps a merchant's own line", () => {
    const own = { shipped: { next_i18n: { ar: "المندوب مالتنا اسمه علي." } } };
    expect(resolveNarrative("shipped", "ar", own, { ...BOTH, doorCash: "none" }).next).toBe("المندوب مالتنا اسمه علي.");
  });
});

describe("coerceStage", () => {
  it("passes a stage name through unchanged", () => {
    for (const stage of CUSTOMER_ORDER_STAGES) expect(coerceStage(stage)).toBe(stage);
  });

  it("maps an internal status", () => {
    expect(coerceStage("in_transit")).toBe("shipped");
    expect(coerceStage("return_pending")).toBe("returning");
  });

  it("falls back to placed for garbage", () => {
    expect(coerceStage("???")).toBe("placed");
    expect(coerceStage(undefined)).toBe("placed");
  });
});
