import { z } from "zod";
import { formatCount } from "@/lib/format";

/**
 * "Ask the shop" on a receipt (money desk q4, Ali's yes 29 Nov): a ready
 * WhatsApp message to the owner, in Iraqi Arabic, for the three things that
 * stop staff approving a receipt. Staff may edit it before it opens.
 */

export const RECEIPT_QUESTION_TOPICS = ["wrong_amount", "unclear_photo", "not_found"] as const;
export type ReceiptQuestionTopic = (typeof RECEIPT_QUESTION_TOPICS)[number];

/** The topic buttons, in the console's words. */
export const RECEIPT_QUESTION_LABELS: Record<ReceiptQuestionTopic, string> = {
  wrong_amount: "Wrong amount",
  unclear_photo: "Unclear photo",
  not_found: "Transfer not found",
};

/** What the log route takes: which question staff opened WhatsApp with. */
export const receiptQuestionSchema = z.object({ topic: z.enum(RECEIPT_QUESTION_TOPICS) });

/** The message for `topic`, with the shop's own figure written as "25,000 د.ع". */
export function receiptQuestionText(topic: ReceiptQuestionTopic, amountIqd: number): string {
  const amount = formatCount(amountIqd);
  switch (topic) {
    case "wrong_amount":
      return `هلا، وصلنا وصل التحويل اللي دزيتوه بمبلغ ${amount} د.ع، بس المبلغ اللي وصل لحسابنا مختلف. تكدرون تتأكدون من التحويل وتدزولنا صورة واضحة للوصل؟`;
    case "unclear_photo":
      return `هلا، وصلنا وصل التحويل بمبلغ ${amount} د.ع بس الصورة مو واضحة. تكدرون تدزولنا صورة أوضح حتى نضيف الرصيد بسرعة؟`;
    case "not_found":
      return `هلا، وصلنا طلب الشحن بمبلغ ${amount} د.ع، بس ما لكينا التحويل بحسابنا لحد هسه. تكدرون تتأكدون منه وتدزولنا رقم العملية؟`;
  }
}
