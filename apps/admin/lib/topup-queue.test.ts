import { describe, expect, it } from "vitest";
import {
  alreadyDecidedText,
  amountStillOwed,
  billingLine,
  creditedRepeatsOf,
  EMPTY_PAYMENT_DETAILS,
  lockedChip,
  paymentDetailsSchema,
  readPaymentDetails,
  receiptKind,
  receiptWait,
  repeatLines,
  repeatReceiptAnswerSchema,
  topupClaimSchema,
  topupDecisionSchema,
  topupNoteBodySchema,
  topupQueueRowSchema,
  notCredited,
  topupWarnings,
  transferNoSchema,
  TRANSFER_NO_REFUSALS,
  transferRefusalWords,
  transferRepeatLines,
} from "./topup-queue";

const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER = "55555555-5555-4555-8555-555555555555";

describe("amountStillOwed", () => {
  const billing = { locked: true, reason: "unpaid" as const, plan: "basic", price_iqd: 9000, renewal_off: false };

  it("is the next payment minus the wallet for a locked shop", () => {
    expect(amountStillOwed({ billing, balance_iqd: 1200 })).toBe(7800);
  });

  it("is zero when the wallet already covers the plan", () => {
    expect(amountStillOwed({ billing, balance_iqd: 12000 })).toBe(0);
  });

  it("is zero for a shop that is not locked, whatever its wallet", () => {
    expect(amountStillOwed({ billing: { ...billing, locked: false, reason: null }, balance_iqd: -5000 })).toBe(0);
    expect(amountStillOwed({ billing: null, balance_iqd: 0 })).toBe(0);
  });
});

describe("lockedChip", () => {
  const billing = { locked: true, reason: "unpaid" as const, plan: "basic", price_iqd: 9000, renewal_off: false };

  it("says what still opens a locked shop, or that this payment does", () => {
    expect(lockedChip({ billing, balance_iqd: 1200, tenant_status: "active" })).toBe("Locked: month not paid · needs 7,800 IQD to open");
    expect(lockedChip({ billing: { ...billing, reason: "trial_ended" }, balance_iqd: 9000, tenant_status: "trial" })).toBe(
      "Locked: trial ended, not paid · this payment opens it",
    );
  });

  it("does not promise a paused shop opens with the money: it opens once the pause lifts", () => {
    expect(lockedChip({ billing, balance_iqd: 9000, tenant_status: "limited" })).toBe(
      "Locked: month not paid · paused, opens once the pause lifts",
    );
  });

  it("says what a paused shop that is short still needs before the pause lifts", () => {
    expect(lockedChip({ billing, balance_iqd: 1200, tenant_status: "limited" })).toBe(
      "Locked: month not paid · paused; needs 7,800 IQD, then opens once the pause lifts",
    );
  });

  it("with renewal off, never says this payment opens it, paused or not", () => {
    // Round 20 (Fermi's rule, 20261119073654): an approved receipt charges no
    // month that ended with renewal off; the shop pays on its lock screen.
    const off = { ...billing, renewal_off: true };
    for (const tenant_status of ["active", "limited"]) {
      expect(lockedChip({ billing: off, balance_iqd: 9000, tenant_status })).toBe(
        "Locked: month not paid · renewal off, so this payment alone does not open it",
      );
    }
    expect(lockedChip({ billing: off, balance_iqd: 0, tenant_status: "active" })).not.toContain("to open");
  });

  it("says Locked without a reason rather than guess one", () => {
    expect(lockedChip({ billing: { ...billing, reason: null }, balance_iqd: 9000, tenant_status: "active" })).toBe(
      "Locked · this payment opens it",
    );
  });

  it("is nothing for a shop that is not locked", () => {
    expect(lockedChip({ billing: { ...billing, locked: false, reason: null }, balance_iqd: 0, tenant_status: "limited" })).toBeNull();
    expect(lockedChip({ billing: null, balance_iqd: 0, tenant_status: "active" })).toBeNull();
  });
});

// Payments kept its own plan map with no "internal", and a shop with no
// billing row read "No plan plan" (round 19).
describe("billingLine", () => {
  const billing = { locked: false, reason: null, plan: "starter", price_iqd: 9000, renewal_off: false };

  it("names the plan as the merchant does, then the next payment and the wallet", () => {
    expect(billingLine({ billing: { ...billing, plan: "growth", price_iqd: 25000 }, balance_iqd: 4000 })).toBe(
      "Team plan · next payment 25,000 IQD · wallet 4,000 IQD",
    );
    expect(billingLine({ billing: { ...billing, plan: "internal", price_iqd: 0 }, balance_iqd: 0 })).toBe(
      "Internal (no billing) · next payment 0 IQD · wallet 0 IQD",
    );
    expect(billingLine({ billing: null, balance_iqd: 1500 })).toBe("No plan · wallet 1,500 IQD");
  });
});

describe("topupWarnings", () => {
  it("says nothing when nothing stands out", () => {
    expect(topupWarnings({ tenant_id: TENANT, same_file: [], same_amount_recent: 0 })).toEqual([]);
  });

  it("names the other shop that sent the same receipt file and where its request stands", () => {
    expect(
      topupWarnings({
        tenant_id: TENANT,
        same_amount_recent: 0,
        same_file: [
          { id: OTHER, display_id: 100012, business_name: "Other", outcome: "approved", created_at: "2026-11-10T00:00:00Z" },
          { id: TENANT, display_id: null, business_name: null, outcome: null, created_at: "2026-11-11T00:00:00Z" },
        ],
      }),
    ).toEqual([
      "Same receipt file as a request from shop #100012 (approved)",
      "Same receipt file as a request from another shop (waiting)",
    ]);
  });

  it("counts other requests for the same amount, in plain words", () => {
    expect(topupWarnings({ tenant_id: TENANT, same_file: [], same_amount_recent: 1 })).toEqual([
      "1 other request for the same amount from this shop within 7 days",
    ]);
    expect(topupWarnings({ tenant_id: TENANT, same_file: [], same_amount_recent: 3 })).toEqual([
      "3 other requests for the same amount from this shop within 7 days",
    ]);
  });
});

describe("receiptKind", () => {
  it("reads a PDF by its extension, any case, and everything else as a photo", () => {
    expect(receiptKind("t/a.pdf")).toBe("pdf");
    expect(receiptKind("t/a.PDF")).toBe("pdf");
    expect(receiptKind("t/a.jpg")).toBe("image");
    expect(receiptKind("t/pdf.png")).toBe("image");
  });
});

describe("topupDecisionSchema", () => {
  it("takes an approval with or without the amount that arrived", () => {
    expect(topupDecisionSchema.parse({ approve: true })).toEqual({ approve: true });
    expect(topupDecisionSchema.parse({ approve: true, amount: 9000 })).toEqual({ approve: true, amount: 9000 });
  });

  // Round 21 (UX new 7): "Qi 12" passed as a reason; the box's rule counts letters.
  it("needs a reason with 3 letters in any script to refuse", () => {
    expect(topupDecisionSchema.safeParse({ approve: false, reason: "Qi 12" }).success).toBe(false);
    expect(topupDecisionSchema.safeParse({ approve: false, reason: "خطأ" }).success).toBe(true);
  });

  it("needs a reason of up to 300 characters to refuse, and trims it", () => {
    expect(topupDecisionSchema.parse({ approve: false, reason: "  Wrong account " })).toEqual({
      approve: false,
      reason: "Wrong account",
    });
    expect(topupDecisionSchema.safeParse({ approve: false }).success).toBe(false);
    expect(topupDecisionSchema.safeParse({ approve: false, reason: "  no  " }).success).toBe(false);
    expect(topupDecisionSchema.safeParse({ approve: false, reason: "x".repeat(301) }).success).toBe(false);
  });

  it("keeps the amount whole and inside the database's limits", () => {
    for (const amount of [999, 10_000_001, 1000.5]) {
      expect(topupDecisionSchema.safeParse({ approve: true, amount }).success).toBe(false);
    }
  });

  it("takes a reason, trimmed, for adding a receipt that was already credited, with 3 letters in any script and 300 at most", () => {
    expect(topupDecisionSchema.parse({ approve: true, amount: 9000, override_reason: "  Two transfers, one number " })).toEqual({
      approve: true,
      amount: 9000,
      override_reason: "Two transfers, one number",
    });
    expect(topupDecisionSchema.safeParse({ approve: true, override_reason: "خطأ" }).success).toBe(true);
    expect(topupDecisionSchema.safeParse({ approve: true, override_reason: " no " }).success).toBe(false);
    expect(topupDecisionSchema.safeParse({ approve: true, override_reason: "x".repeat(301) }).success).toBe(false);
  });
});

describe("the receipts a receipt repeats", () => {
  const NOW = new Date("2026-11-29T12:00:00Z");
  const SENT = "2026-11-27T09:00:00Z";
  type Outcome = "approved" | "rejected" | null;
  const sameFile = (outcome: Outcome, extra: { id?: string; display_id?: number | null; business_name?: string | null } = {}) => ({
    id: OTHER,
    display_id: 100012 as number | null,
    business_name: "Basra Shoes" as string | null,
    outcome,
    created_at: SENT,
    ...extra,
  });
  const byNumber = (outcome: Outcome, extra: { id?: string; same_shop?: boolean } = {}) => ({
    ...sameFile(outcome),
    tenant_id: TENANT,
    amount_iqd: 25000,
    same_shop: false,
    ...extra,
  });

  it("counts only receipts that were approved: a refused or waiting one does not block", () => {
    const row = {
      same_file: [sameFile("rejected"), sameFile(null, { id: TENANT })],
      transfer_no_repeats: [byNumber("rejected"), byNumber(null, { id: TENANT })],
    };
    expect(creditedRepeatsOf(row)).toEqual([]);
  });

  it("names an approved receipt with the same number, and one with the same file", () => {
    const row = {
      same_file: [sameFile("approved", { id: TENANT, display_id: 100200, business_name: "Kut Perfumes" })],
      transfer_no_repeats: [byNumber("approved")],
    };
    expect(creditedRepeatsOf(row)).toEqual([
      { id: OTHER, display_id: 100012, business_name: "Basra Shoes", same_shop: false, sent_at: SENT, same_transfer_no: true, same_file: false },
      { id: TENANT, display_id: 100200, business_name: "Kut Perfumes", same_shop: null, sent_at: SENT, same_transfer_no: false, same_file: true },
    ]);
  });

  it("joins the number and the file when one receipt has both", () => {
    const row = {
      same_file: [sameFile("approved")],
      transfer_no_repeats: [byNumber("approved", { same_shop: true })],
    };
    expect(creditedRepeatsOf(row)).toEqual([
      { id: OTHER, display_id: 100012, business_name: "Basra Shoes", same_shop: true, sent_at: SENT, same_transfer_no: true, same_file: true },
    ]);
    expect(repeatLines(creditedRepeatsOf(row), NOW)[0].text).toBe("Same transfer number and file as another receipt from this shop, sent Fri 27 Nov. Its money was added.");
    expect(repeatLines(creditedRepeatsOf(row), NOW, "ar")[0].text).toBe("نفس رقم التحويل ونفس الملف مال وصل ثاني من هذا المتجر، انرسل الجمعة 27 تشرين الثاني، وفلوسه انضافت.");
    expect(notCredited(row.same_file)).toEqual([]);
  });

  it("says why each one counts, in the shop's own direction", () => {
    const lines = repeatLines([
      { id: OTHER, display_id: null, business_name: null, same_shop: null, same_transfer_no: false, same_file: true },
      { id: TENANT, display_id: 100012, business_name: "عطور الكوت", same_shop: false, same_transfer_no: true, same_file: false },
    ], NOW);
    expect(lines.map((line) => line.text)).toEqual([
      "Same file as the receipt from another shop. Its money was added.",
      "Same transfer number as the receipt from عطور الكوت #100012. Its money was added.",
    ]);
    expect(lines[1]).toMatchObject({ shop: "عطور الكوت", shopNo: " #100012" });
  });

  it("reads the console's 422 answer, and nothing else", () => {
    const repeat = {
      id: OTHER,
      display_id: 100012,
      business_name: "Basra Shoes",
      amount_iqd: 25000,
      credited_iqd: 25000,
      decided_at: "2026-11-29T09:00:00Z",
      same_shop: false,
      same_transfer_no: true,
      same_file: false,
    };
    expect(repeatReceiptAnswerSchema.safeParse({ code: "repeat_receipt", repeats: [repeat], can_override: true }).success).toBe(true);
    expect(repeatReceiptAnswerSchema.safeParse({ error: "Top-up failed" }).success).toBe(false);
  });
});

describe("payment details", () => {
  const filled = {
    qi_card: " 1234 5678 ",
    qi_card_name: "Fermi",
    zain_cash: "",
    support_whatsapp: "9647701234567",
    working_hours: "Sat–Thu, 10 am–6 pm",
    legal_name: "Fermi LLC",
  };

  it("trims what staff type", () => {
    expect(paymentDetailsSchema.parse(filled).qi_card).toBe("1234 5678");
  });

  it("keeps the support WhatsApp to digits so the shop's link opens", () => {
    expect(paymentDetailsSchema.safeParse({ ...filled, support_whatsapp: "+9647701234567" }).success).toBe(true);
    expect(paymentDetailsSchema.safeParse({ ...filled, support_whatsapp: "0770 123 4567" }).success).toBe(false);
    expect(paymentDetailsSchema.safeParse({ ...filled, support_whatsapp: "" }).success).toBe(true);
  });

  it("reads the stored setting leniently: missing or non-text fields are empty", () => {
    expect(readPaymentDetails(null)).toEqual(EMPTY_PAYMENT_DETAILS);
    expect(readPaymentDetails("text")).toEqual(EMPTY_PAYMENT_DETAILS);
    expect(readPaymentDetails({ qi_card: " 77 ", zain_cash: 123 })).toEqual({ ...EMPTY_PAYMENT_DETAILS, qi_card: "77" });
  });
});

describe("alreadyDecidedText", () => {
  it("says how the receipt was decided before this click", () => {
    expect(alreadyDecidedText({ error: "Request already decided", outcome: "approved" })).toBe(
      "This receipt was already approved, so your decision changed nothing.",
    );
    expect(alreadyDecidedText({ error: "Request already decided", outcome: "rejected" })).toBe(
      "This receipt was already refused, so your decision changed nothing.",
    );
  });

  it("still says it was decided when the answer does not say how", () => {
    expect(alreadyDecidedText(null)).toBe("This receipt was already decided, so your decision changed nothing.");
    expect(alreadyDecidedText({ outcome: "lost" })).toBe("This receipt was already decided, so your decision changed nothing.");
  });
});

describe("the queue row with the money desk's fields", () => {
  const before = {
    id: "44444444-4444-4444-8444-444444444444",
    tenant_id: TENANT,
    display_id: 100095,
    business_name: "Kut Perfumes",
    tenant_status: "active",
    amount_iqd: 25000,
    method: "qi_card",
    receipt_path: `${TENANT}/r.jpg`,
    created_at: "2026-11-29T10:00:00Z",
    balance_iqd: "0",
    billing: null,
    same_file: [],
    same_amount_recent: 0,
  };

  it("reads the queue from before 20261129230113 as nobody checking, no number and no notes", () => {
    // The console build is live before that migration (its header), so the page and the bell keep working.
    expect(topupQueueRowSchema.parse(before)).toMatchObject({
      contact_phone: null,
      claimed_by: null,
      claimed_name: null,
      claimed_at: null,
      transfer_no: null,
      transfer_no_repeats: [],
      notes: [],
    });
  });

  it("reads the claim, the transfer number, its repeats and the notes", () => {
    const row = topupQueueRowSchema.parse({
      ...before,
      contact_phone: "07701234567",
      claimed_by: "11111111-1111-4111-8111-111111111111",
      claimed_name: "Sara",
      claimed_at: "2026-11-29T10:05:00Z",
      transfer_no: "445566",
      transfer_no_repeats: [
        {
          id: OTHER,
          tenant_id: OTHER,
          display_id: 100012,
          business_name: "Basra Shoes",
          amount_iqd: 25000,
          outcome: "approved",
          created_at: "2026-11-27T09:00:00Z",
          same_shop: false,
        },
      ],
      notes: [{ id: OTHER, admin_name: "Sara", body: "Asked Qi", created_at: "2026-11-29T10:06:00Z" }],
    });
    expect(row.claimed_name).toBe("Sara");
    expect(row.transfer_no_repeats[0].same_shop).toBe(false);
    expect(row.notes[0].body).toBe("Asked Qi");
  });

  it("refuses a claim that is not a staff member's id", () => {
    expect(topupQueueRowSchema.safeParse({ ...before, claimed_by: "Sara" }).success).toBe(false);
  });
});

describe("a transfer number that was not saved", () => {
  it("is explained in the page's language, and anything unknown in the server's own words", () => {
    const { words, ar } = TRANSFER_NO_REFUSALS.bad_number;
    expect(transferRefusalWords(words, "en")).toBe(words);
    expect(transferRefusalWords(words, "ar")).toBe(ar);
    expect(transferRefusalWords("Unauthorized", "ar")).toBe("Unauthorized");
    for (const refusal of Object.values(TRANSFER_NO_REFUSALS)) expect(transferRefusalWords(refusal.words, "ar")).toMatch(/^[\u0600-\u06FF0-9 .]+$/);
  });
});

describe("transferRepeatLines", () => {
  const NOW = new Date("2026-11-29T12:00:00Z");
  const other = {
    id: OTHER,
    tenant_id: TENANT,
    display_id: 100095,
    business_name: "Kut Perfumes",
    amount_iqd: 25000,
    outcome: "rejected" as const,
    created_at: "2026-11-27T09:00:00Z",
    same_shop: true,
  };

  const texts = (repeats: Parameters<typeof transferRepeatLines>[0]) => transferRepeatLines(repeats, NOW).map((line) => line.text);

  it("names the shop's own other receipt, its day and how it ended", () => {
    expect(texts([other])).toEqual(["Same number on another receipt: Kut Perfumes #100095, Fri 27 Nov, refused"]);
    expect(transferRepeatLines([other], NOW)[0]).toMatchObject({ otherShop: false, shop: "Kut Perfumes", shopNo: " #100095" });
  });

  it("says it louder when the number is on another shop's receipt", () => {
    const line = { ...other, same_shop: false, business_name: "عطور الكوت", display_id: 100012, outcome: "approved" as const };
    expect(texts([line])).toEqual(["Same number on a receipt from another shop: عطور الكوت #100012, Fri 27 Nov, approved. Check before adding money."]);
    expect(transferRepeatLines([line], NOW)[0]).toMatchObject({ otherShop: true, shop: "عطور الكوت" });
  });

  it("says a receipt still waiting is waiting", () => {
    expect(texts([{ ...other, outcome: null, display_id: null }])).toEqual(["Same number on another receipt: Kut Perfumes, Fri 27 Nov, waiting"]);
  });
});

describe("receiptWait", () => {
  // 2026-11-29 is a Sunday; Baghdad is UTC+3 all year.
  const at = (baghdad: string) => Date.parse(`${baghdad}+03:00`);

  it("counts minutes inside support hours", () => {
    expect(receiptWait("2026-11-29T07:00:00Z", at("2026-11-29T10:18:00"))).toEqual({ minutes: 18, label: "Waiting 18 min" });
    expect(receiptWait("2026-11-29T07:00:00Z", at("2026-11-29T10:00:30"))).toEqual({ minutes: 0, label: "Just in" });
    expect(receiptWait("2026-11-29T07:00:00Z", at("2026-11-29T12:05:00"))).toEqual({ minutes: 125, label: "Waiting 2 h 5 min" });
    expect(receiptWait("2026-11-29T07:00:00Z", at("2026-11-29T12:00:00"))).toEqual({ minutes: 120, label: "Waiting 2 h" });
  });

  it("says it in whole Arabic words", () => {
    const wait = (now: string) => receiptWait("2026-11-29T07:00:00Z", at(now), "ar").label;
    expect(wait("2026-11-29T10:04:00")).toBe("ينتظر 4 دقايق");
    expect(wait("2026-11-29T12:05:00")).toBe("ينتظر ساعتين و5 دقايق");
    expect(wait("2026-11-30T21:00:00")).toBe("ينتظر يوم و11 ساعة");
  });

  it("starts a receipt sent at night at 9 AM", () => {
    // Sent at 02:00 Baghdad: at 09:20 it has waited 20 minutes, not 7 h 20.
    expect(receiptWait("2026-11-28T23:00:00Z", at("2026-11-29T09:20:00"))).toEqual({ minutes: 20, label: "Waiting 20 min" });
    expect(receiptWait("2026-11-28T23:00:00Z", at("2026-11-29T03:00:00"))).toEqual({ minutes: 0, label: "Waits from 9 AM" });
  });
});

describe("the receipt steps' bodies", () => {
  /** The id the browser makes for one press (lib/request-ids.ts). */
  const PRESS = "44444444-4444-4444-8444-444444444444";

  it("claims or takes over, nothing else, with the press's own id", () => {
    expect(topupClaimSchema.safeParse({ take_over: false, request_id: PRESS }).success).toBe(true);
    expect(topupClaimSchema.safeParse({ take_over: "yes", request_id: PRESS }).success).toBe(false);
    expect(topupClaimSchema.safeParse({ request_id: PRESS }).success).toBe(false);
    // A retry has to send the same id, so a claim without one is refused.
    expect(topupClaimSchema.safeParse({ take_over: false }).success).toBe(false);
  });

  it("keeps a note to 1 to 500 characters, trimmed", () => {
    expect(topupNoteBodySchema.parse({ body: "  Asked Qi  " }).body).toBe("Asked Qi");
    expect(topupNoteBodySchema.safeParse({ body: "   " }).success).toBe(false);
    expect(topupNoteBodySchema.safeParse({ body: "x".repeat(501) }).success).toBe(false);
  });

  it("takes a transfer number as typed, empty to clear it, for the database to clean", () => {
    expect(transferNoSchema.safeParse({ transfer_no: "٤٤٥ ٥٦٦" }).success).toBe(true);
    expect(transferNoSchema.safeParse({ transfer_no: "" }).success).toBe(true);
    expect(transferNoSchema.safeParse({ transfer_no: "1".repeat(81) }).success).toBe(false);
    expect(transferNoSchema.safeParse({ transfer_no: 445566 }).success).toBe(false);
  });
});
