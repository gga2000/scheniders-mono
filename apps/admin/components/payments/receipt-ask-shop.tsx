"use client";

import { useStaffTexts } from "@/hooks/use-staff-texts";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { answerLostWords } from "@/lib/answer-lost";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import {
  RECEIPT_QUESTION_LABELS,
  RECEIPT_QUESTION_TOPICS,
  receiptQuestionText,
  type ReceiptQuestionTopic,
} from "@/lib/receipt-questions";
import type { TopupQueueItem } from "@/lib/topup-queue";

/**
 * "Ask the shop" (money desk q4): a ready message to the owner in Iraqi
 * Arabic for a wrong amount, an unclear photo or a transfer not found, which
 * staff may edit, then open in WhatsApp. Opening it notes the question on the
 * shop's timeline; a note that fails says so and never stops the message.
 */
export function ReceiptAskShop({ row }: { row: TopupQueueItem }) {
  const [topic, setTopic] = useState<ReceiptQuestionTopic | null>(null);
  const [text, setText] = useState("");
  const number = ownerWhatsAppNumber(row.contact_phone);
  const saveOnce = useSaveOnce();
  const { overrides } = useStaffTexts();
  const noted = useMutation({
    mutationFn: (asked: ReceiptQuestionTopic) =>
      saveOnce<unknown>(
        `/api/wallet-topup-requests/${row.id}/question`,
        { topic: asked },
        answerLostWords("the shop's timeline"),
        "Please try again.",
      ),
  });
  const pick = (next: ReceiptQuestionTopic) => {
    setTopic(next);
    setText(receiptQuestionText(next, row.amount_iqd, overrides));
    noted.reset();
  };
  const message = text.trim();

  return (
    <section className="space-y-2" aria-label="Ask the shop" data-testid="receipt-ask-shop">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-foreground/70">
        <MessageCircle className="h-3 w-3" />
        Ask the shop
      </h3>
      {number === null ? (
        <p className="text-xs text-foreground/70">No owner phone on file</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {RECEIPT_QUESTION_TOPICS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={topic === option}
                onClick={() => pick(option)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                  topic === option
                    ? "border-foreground bg-foreground text-background"
                    : "border-[var(--card-border)] text-foreground hover:bg-foreground/5",
                )}
              >
                {RECEIPT_QUESTION_LABELS[option]}
              </button>
            ))}
          </div>
          {topic && (
            <div className="space-y-1.5">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={4}
                dir="rtl"
                lang="ar"
                aria-label="Message to the shop"
                className="w-full resize-y rounded-xl bg-white/80 px-3 py-1.5 text-sm leading-relaxed ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
              />
              {message ? (
                <a
                  href={whatsAppChatLink(number, message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => noted.mutate(topic)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3 w-3" />
                  Open WhatsApp
                </a>
              ) : (
                <p className="text-xs text-foreground/70">Write the message first.</p>
              )}
              {noted.isError && (
                <p className="text-xs text-[var(--ink-amber)]">
                  WhatsApp opened. The question may not be on the shop&apos;s timeline: {noted.error.message}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
