import { describe, expect, it } from "vitest";
import { DEFAULT_NARRATIVES } from "./order-status";
import { buildPolicyPage, type PolicyFacts, type PolicyKind } from "./policy-pages";
import { TO_HER, saidToHer } from "./to-her";

// The list of words is closed: a line with one it does not have is found by the
// store's own test (apps/storefront/app/shopper-voice.test.ts).

/** The lines a store prints most, as they are written and as a shop for women
 *  says them. */
const LINES = [
  ["سلتك", "سلتچ"],
  ["ماكو شي بسلتك", "ماكو شي بسلتچ"],
  ["كمّل طلبك", "كمّلي طلبچ"],
  ["أكّد الطلب", "أكّدي الطلب"],
  ["تدفع نقداً للمندوب، وما تدفع شي قبلها.", "تدفعين نقداً للمندوب، وما تدفعين شي قبلها."],
  ["ما كدرنا نسجّل طلبك. جرّب مرة ثانية.", "ما كدرنا نسجّل طلبچ. جرّبي مرة ثانية."],
  ["اكتب رقم موبايل عراقي صحيح.", "اكتبي رقم موبايل عراقي صحيح."],
  ["وصلنا طلبك، نتصل بيك حتى نأكد العنوان", "وصلنا طلبچ، نتصل بيچ حتى نأكد العنوان"],
  ["تكدر تفتح الطلب وتشيّك عليه قبل ما تدفع.", "تكدرين تفتحين الطلب وتشيّكين عليه قبل ما تدفعين."],
  ["المتجر عدّل طلبك هسه. شوفه وجرّب مرة ثانية.", "المتجر عدّل طلبچ هسه. شوفيه وجرّبي مرة ثانية."],
  ["ضيف {name} وانت تاخذ {points} لما يوصله الطلب", "ضيفي {name} وانتي تاخذين {points} لما يوصله الطلب"],
  ["ليش الناس تحب منتجاتنا", "ليش الناس تحب منتجاتنا"],
  ["تكتب عنوانك وتأكد طلبك", "تكتبين عنوانچ وتأكدين طلبچ"],
  ["تواصل معنا خلال 7 أيام", "تواصلي معنا خلال 7 أيام"],
  ["وإذا تحتاج تغيّره راسلنا", "وإذا تحتاجين تغيّرينه راسلينا"],
  ["هلا بيك، نوّرتنا", "هلا بيچ، نوّرتينا"],
] as const;

/** Not the shop's words to her: what she tells the shop, and what she writes
 *  to someone else. */
const NOT_OURS = [
  "دز طلبي",
  "ضيف {name} لطلبي بـ {price}",
  "ضيف موقعي هسه",
  "كمّلها إلي",
  "إي، ضيفها",
  "كل سنة وانت أحلى",
  "فخورين بيك، والجاي أحلى.",
  "آسف، وانت تستاهل كل الورد.",
];

describe("the app's words said to a woman", () => {
  it.each(LINES)("%s", (line, said) => {
    expect(saidToHer(line)).toBe(said);
  });

  it.each(LINES)("%s, said twice, is the same line", (line, said) => {
    expect(saidToHer(saidToHer(line))).toBe(said);
  });

  // One that stands after its own shorter beginning is never reached.
  it.each(TO_HER.own)("the phrase %s is found", (phrase, said) => {
    expect(saidToHer(phrase)).toBe(said);
  });

  it.each(NOT_OURS)("%s stays as it is written", (line) => {
    expect(saidToHer(line)).toBe(line);
  });

  it("every state of an order speaks to her", () => {
    const lines = Object.values(DEFAULT_NARRATIVES).flatMap((stage) => Object.values(stage).flatMap((words) => (typeof words === "object" && words !== null && "ar" in words ? [String(words.ar)] : [])));
    expect(lines.length).toBeGreaterThan(20);
    expect(lines.map(saidToHer).join(" ")).not.toMatch(/(?:طلب|رقم|عنوان|بي|ويا|من)ك(?![ء-ي])/);
  });
});

describe("the policy pages", () => {
  const facts: PolicyFacts = { shopName: "طلبك", commerce: null, whatsapp: "07701234567", phone: null };
  const kinds: PolicyKind[] = ["shipping", "returns", "privacy", "terms"];

  it("speak to her, and never change the shop's own name", () => {
    const pages = kinds.map((kind) => buildPolicyPage(kind, facts, "ar", saidToHer).body_md);
    expect(pages.join("\n")).toContain("طلبك متجر أونلاين بالعراق");
    expect(pages.join("\n").replaceAll("طلبك متجر", "").replaceAll("من طلبك", "").replaceAll("فريق طلبك", "")).not.toMatch(/طلبك(?![ء-ي])/);
  });

  it("stay as they are written without a voice", () => {
    for (const kind of kinds) {
      expect(buildPolicyPage(kind, facts, "ar", (line) => line)).toEqual(buildPolicyPage(kind, facts, "ar"));
    }
  });
});
