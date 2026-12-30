import { describe, expect, it } from "vitest";
import { sayAll, sayShipped, speak, speaker, type Voice } from "./voice";

/** A voice of a few words, so that each rule shows by itself. */
const TO_HER: Voice = {
  yours: "سلتك طلبك",
  orders: "شوف أكّد",
  does: "تدفع",
  own: [
    ["إي، شوف", "إي، شوف"],
    ["انت تاخذ", "انتي تاخذين"],
    ["انت", "انتي"],
  ],
  others: ["المتجر"],
  mine: "طلبي",
};

describe("speak", () => {
  const say = speak(TO_HER);

  it.each([
    ["the last letter of your", "شوف سلتك", "شوفي سلتچ"],
    ["a word with a letter written onto it", "وشوف شكو بسلتك", "وشوفي شكو بسلتچ"],
    ["a verb with him, her or us at its end", "شوفه، أكّدها، تدفعه", "شوفيه، أكّديها، تدفعينه"],
    ["the longer of two phrases that begin alike", "انت تاخذه؟ انت", "انتي تاخذه؟ انتي"],
    ["a phrase of its own", "انت تاخذ هدية", "انتي تاخذين هدية"],
  ])("changes %s", (_, line, said) => {
    expect(say(line)).toBe(said);
  });

  it.each([
    ["words that only begin or end like the listed ones", "سلتكم والشوفان"],
    ["what the shop has done, not the shopper", "المتجر أكّد"],
    ["a phrase that stands for itself", "إي، شوف"],
    ["what the shopper tells the shop", "أكّد طلبي"],
    ["another language", "Pay on delivery, سەبەتەکەت ببینە"],
  ])("leaves %s", (_, line) => {
    expect(say(line)).toBe(line);
  });

  it("reads a page row by row: the shopper's own words in one leave the next to the shop", () => {
    expect(say("أكّد طلبي\nشوف سلتك")).toBe("أكّد طلبي\nشوفي سلتچ");
  });
});

describe("speaker", () => {
  it("says every line as it is written in a shop without a voice", () => {
    expect(speaker(undefined)("شوف سلتك")).toBe("شوف سلتك");
  });

  it("is one and the same for a voice, however often a page asks for it", () => {
    expect(speaker(TO_HER)).toBe(speaker(TO_HER));
    expect(speaker(TO_HER)("شوف سلتك")).toBe("شوفي سلتچ");
  });
});

const say = speaker(TO_HER);

describe("sayAll", () => {
  it("says the Arabic of every line and leaves everything else in place", () => {
    const words = { title: { ar: "شوف سلتك", en: "See your cart" }, rows: [{ label: { ar: "طلبك" }, href: "/cart", n: 3 }], none: null, note: "شوف" };
    expect(sayAll(words, say)).toEqual({
      title: { ar: "شوفي سلتچ", en: "See your cart" },
      rows: [{ label: { ar: "طلبچ" }, href: "/cart", n: 3 }],
      none: null,
      note: "شوف",
    });
  });
});

describe("sayShipped", () => {
  it("says only the lines that stand as the app ships them: a merchant's own stay as typed", () => {
    const shipped = { title: { ar: "شوف سلتك" }, note: { ar: "تدفع للمندوب" } };
    const settings = { title: { ar: "شوف سلتك" }, note: { ar: "تدفع عند المحل" } };
    expect(sayShipped(settings, shipped, say)).toEqual({ title: { ar: "شوفي سلتچ" }, note: { ar: "تدفع عند المحل" } });
  });
});
