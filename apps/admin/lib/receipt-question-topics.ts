/**
 * The three things staff write to a shop about its receipt, by name only. On
 * their own because every page carries the receipts queue (the menu's count,
 * the bell): the messages behind them, with all the other WhatsApp texts, load
 * where one is written (lib/receipt-questions).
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
