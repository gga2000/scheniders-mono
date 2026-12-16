import { z } from "zod";
import { formatCount } from "@/lib/format";
import { staffRequestIdSchema } from "@/lib/staff-reason";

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

/** The same buttons in Arabic, for the pages that offer it. */
export const RECEIPT_QUESTION_LABELS_AR: Record<ReceiptQuestionTopic, string> = {
  wrong_amount: "المبلغ غلط",
  unclear_photo: "الصورة مو واضحة",
  not_found: "التحويل ما موجود",
};

/** What the log route takes: which question staff opened WhatsApp with, and the press's id. */
export const receiptQuestionSchema = z.object({ topic: z.enum(RECEIPT_QUESTION_TOPICS), request_id: staffRequestIdSchema });

/**
 * The message for `topic`, with the shop's own figure written as "25,000 د.ع".
 * It goes from a staff member's own WhatsApp, so it says it is from فيرمي,
 * and talks to the owner as one person, as the payment reminders do.
 */
export function receiptQuestionText(topic: ReceiptQuestionTopic, amountIqd: number): string {
  const amount = formatCount(amountIqd);
  switch (topic) {
    case "wrong_amount":
      return `هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ ${amount} د.ع، بس المبلغ اللي وصل لحسابنا مو نفسه. تكدر تتأكد من المبلغ اللي حولته وتدزلنا صورة الوصل؟`;
    case "unclear_photo":
      return `هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ ${amount} د.ع، بس الصورة مو واضحة. تكدر تدزلنا صورة أوضح حتى نضيف الرصيد بسرعة؟`;
    case "not_found":
      return `هلا، وياك فيرمي. وصلنا طلب الشحن بمبلغ ${amount} د.ع، بس ما لكينا التحويل بحسابنا لحد هسه. تكدر تتأكد منه وتدزلنا رقم العملية؟`;
  }
}
