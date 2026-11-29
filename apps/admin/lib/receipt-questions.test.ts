import { describe, expect, it } from "vitest";
import { RECEIPT_QUESTION_LABELS, RECEIPT_QUESTION_TOPICS, receiptQuestionSchema, receiptQuestionText } from "./receipt-questions";

describe("Ask the shop", () => {
  it("has a ready message for each of the three topics, with the shop's own figure", () => {
    expect(receiptQuestionText("wrong_amount", 25000)).toBe(
      "هلا، وصلنا وصل التحويل اللي دزيتوه بمبلغ 25,000 د.ع، بس المبلغ اللي وصل لحسابنا مختلف. تكدرون تتأكدون من التحويل وتدزولنا صورة واضحة للوصل؟",
    );
    expect(receiptQuestionText("unclear_photo", 9000)).toBe(
      "هلا، وصلنا وصل التحويل بمبلغ 9,000 د.ع بس الصورة مو واضحة. تكدرون تدزولنا صورة أوضح حتى نضيف الرصيد بسرعة؟",
    );
    expect(receiptQuestionText("not_found", 1250000)).toBe(
      "هلا، وصلنا طلب الشحن بمبلغ 1,250,000 د.ع، بس ما لكينا التحويل بحسابنا لحد هسه. تكدرون تتأكدون منه وتدزولنا رقم العملية؟",
    );
  });

  it("writes Latin digits only", () => {
    for (const topic of RECEIPT_QUESTION_TOPICS) {
      expect(receiptQuestionText(topic, 25000)).not.toMatch(/[٠-٩۰-۹]/);
    }
  });

  it("names every topic in the console's words, and the log route takes only these", () => {
    expect(Object.keys(RECEIPT_QUESTION_LABELS)).toEqual([...RECEIPT_QUESTION_TOPICS]);
    expect(receiptQuestionSchema.safeParse({ topic: "not_found" }).success).toBe(true);
    expect(receiptQuestionSchema.safeParse({ topic: "discount" }).success).toBe(false);
  });
});
