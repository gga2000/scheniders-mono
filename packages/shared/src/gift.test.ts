import { describe, expect, it } from "vitest";
import {
  GIFT_MESSAGE_MAX,
  amountToCollect,
  cleanOccasions,
  deliveryContact,
  isGiftDelivery,
  normalizeGiftMessage,
} from "./gift";

describe("normalizeGiftMessage", () => {
  it("caps the card at 140 characters as the shopper counts them", () => {
    const long = "ورد".repeat(100);
    expect(Array.from(normalizeGiftMessage(long))).toHaveLength(GIFT_MESSAGE_MAX);
    // An emoji is one character on the card, not two.
    expect(Array.from(normalizeGiftMessage("🌷".repeat(200)))).toHaveLength(GIFT_MESSAGE_MAX);
  });

  it("keeps the text as plain text: markup stays literal, control characters go", () => {
    expect(normalizeGiftMessage("<b>كل سنة</b>\u0000 وإنت\u0007 بخير")).toBe("<b>كل سنة</b> وإنت بخير");
    expect(normalizeGiftMessage("سطر\r\n\n\n\nسطر")).toBe("سطر\n\nسطر");
    expect(normalizeGiftMessage(42)).toBe("");
  });
});

describe("cleanOccasions", () => {
  it("keeps known ids once, in catalogue order", () => {
    expect(cleanOccasions(["love", "x", "birthday", "love"])).toEqual(["birthday", "love"]);
    expect(cleanOccasions(null)).toEqual([]);
  });
});

describe("gift delivery", () => {
  const order = { customer_name: "علي", phone: "07701112222" };
  const gift = { ...order, is_gift: true, recipient_name: "سارة", recipient_phone: "07803334444" };

  it("sends the courier to the receiver, else the customer", () => {
    expect(deliveryContact(gift)).toEqual({ name: "سارة", phone: "07803334444", secondary: "07701112222" });
    expect(deliveryContact(order)).toEqual({ name: "علي", phone: "07701112222", secondary: "" });
    // A flagged gift without a receiver stays with the customer.
    expect(isGiftDelivery({ ...order, is_gift: true })).toBe(false);
  });

  it("collects nothing when the sender paid first, and everything when the receiver pays", () => {
    expect(amountToCollect({ ...gift, payer: "sender" }, 50000)).toBe(0);
    expect(amountToCollect({ ...gift, payer: "recipient" }, 50000)).toBe(50000);
    expect(amountToCollect(order, 50000)).toBe(50000);
  });
});
