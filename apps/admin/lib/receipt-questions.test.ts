import { describe, expect, it } from "vitest";
import { RECEIPT_QUESTION_LABELS, RECEIPT_QUESTION_TOPICS } from "./receipt-question-topics";
import { receiptQuestionSchema, receiptQuestionText } from "./receipt-questions";

describe("Ask the shop", () => {
  it("has a ready message for each of the three topics, with the shop's own figure", () => {
    expect(receiptQuestionText("wrong_amount", 25000)).toBe(
      "هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ 25,000 د.ع، بس المبلغ اللي وصل لحسابنا مو نفسه. تكدر تتأكد من المبلغ اللي حولته وتدزلنا صورة الوصل؟",
    );
    expect(receiptQuestionText("unclear_photo", 9000)).toBe(
      "هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ 9,000 د.ع، بس الصورة مو واضحة. تكدر تدزلنا صورة أوضح حتى نضيف الرصيد بسرعة؟",
    );
    expect(receiptQuestionText("not_found", 1250000)).toBe(
      "هلا، وياك فيرمي. وصلنا طلب الشحن بمبلغ 1,250,000 د.ع، بس ما لكينا التحويل بحسابنا لحد هسه. تكدر تتأكد منه وتدزلنا رقم العملية؟",
    );
  });

  it("writes Latin digits only", () => {
    for (const topic of RECEIPT_QUESTION_TOPICS) {
      expect(receiptQuestionText(topic, 25000)).not.toMatch(/[٠-٩۰-۹]/);
    }
  });

  it("names every topic in the console's words, and the log route takes only these", () => {
    expect(Object.keys(RECEIPT_QUESTION_LABELS)).toEqual([...RECEIPT_QUESTION_TOPICS]);
    const press = "44444444-4444-4444-8444-444444444444";
    expect(receiptQuestionSchema.safeParse({ topic: "not_found", request_id: press }).success).toBe(true);
    expect(receiptQuestionSchema.safeParse({ topic: "discount", request_id: press }).success).toBe(false);
    // A tab from before press ids is told to reload.
    expect(receiptQuestionSchema.safeParse({ topic: "not_found" }).success).toBe(false);
  });
});
