import { z } from "zod";
import { formatCount } from "@/lib/format";
import { staffRequestIdSchema } from "@/lib/staff-reason";
import { fillStaffText, staffTextBody, type StaffTextKey, type StaffTextOverrides } from "@/lib/staff-texts";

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
export function receiptQuestionText(
  topic: ReceiptQuestionTopic,
  amountIqd: number,
  overrides: StaffTextOverrides = {},
): string {
  const amount = `${formatCount(amountIqd)} د.ع`;
  return fillStaffText(staffTextBody(RECEIPT_TEXT_KEY[topic], overrides), { amount });
}

/** Each topic's text on the WhatsApp texts page (lib/staff-texts), where a super admin may reword it. */
const RECEIPT_TEXT_KEY = {
  wrong_amount: "receipt.amount",
  unclear_photo: "receipt.unclear",
  not_found: "receipt.not_found",
} as const satisfies Record<ReceiptQuestionTopic, StaffTextKey>;
