"use client";

import { useStaffTexts } from "@/hooks/use-staff-texts";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { answerLostWords } from "@/lib/answer-lost";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  RECEIPT_QUESTION_LABELS,
  RECEIPT_QUESTION_LABELS_AR,
  RECEIPT_QUESTION_TOPICS,
  receiptQuestionText,
  type ReceiptQuestionTopic,
} from "@/lib/receipt-questions";
import { formatWhen } from "@/lib/format";
import { useTopupRowPatch } from "@/hooks/use-topup-row-patch";
import type { TopupQueueItem } from "@/lib/topup-queue";

/**
 * "Ask the shop" (money desk q4): a ready message to the owner in Iraqi
 * Arabic for a wrong amount, an unclear photo or a transfer not found, which
 * staff may edit, then open in WhatsApp. Opening it notes the question on the
 * shop's timeline; a note that fails says so and never stops the message.
 */
export function ReceiptAskShop({ row, now }: { row: TopupQueueItem; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const [topic, setTopic] = useState<ReceiptQuestionTopic | null>(null);
  const [text, setText] = useState("");
  const number = ownerWhatsAppNumber(row.contact_phone);
  const saveOnce = useSaveOnce();
  const { overrides } = useStaffTexts();
  const patchRow = useTopupRowPatch();
  const noted = useMutation({
    mutationFn: (asked: ReceiptQuestionTopic) =>
      saveOnce<unknown>(
        `/api/wallet-topup-requests/${row.id}/question`,
        { topic: asked },
        ar ? answerLostWords("سجل المتجر", "ar") : answerLostWords("the shop's timeline"),
        t("Please try again.", "جرّب مرة ثانية."),
      ),
    onSuccess: (_answer, asked) => patchRow(row.id, () => ({ asked: { topic: asked, at: new Date().toISOString() } })),
  });
  const pick = (next: ReceiptQuestionTopic) => {
    setTopic(next);
    setText(receiptQuestionText(next, row.amount_iqd, overrides));
    noted.reset();
  };
  const message = text.trim();

  return (
    <section className="space-y-2" aria-label={t("Ask the shop", "اسأل المتجر")} data-testid="receipt-ask-shop">
      <h3 className={cn("flex items-center gap-1 text-xs font-semibold text-foreground/70", ar ? "tracking-normal" : "")}>
        <MessageCircle className="h-3 w-3" />
        {t("Ask the shop", "اسأل المتجر")}
      </h3>
      {row.asked && (
        <p className="text-[13px] text-foreground/70" data-testid="receipt-asked">
          {t("Asked:", "سألناه:")} {(ar ? RECEIPT_QUESTION_LABELS_AR : RECEIPT_QUESTION_LABELS)[row.asked.topic]} ·{" "}
          {formatWhen(row.asked.at, new Date(now), lang)}
        </p>
      )}
      {number === null ? (
        <p className="text-xs text-foreground/70">{t("No owner phone on file", "ماكو رقم صاحب المتجر")}</p>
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
                  "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  topic === option
                    ? "border-foreground bg-foreground text-background"
                    : "border-[var(--card-border)] text-foreground hover:bg-foreground/5",
                )}
              >
                {(ar ? RECEIPT_QUESTION_LABELS_AR : RECEIPT_QUESTION_LABELS)[option]}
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
                aria-label={t("Message to the shop", "رسالة للمتجر")}
                className="w-full resize-y rounded-xl bg-white/80 px-3 py-1.5 text-sm leading-relaxed ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 dark:bg-white/10"
              />
              {message ? (
                <a
                  href={whatsAppChatLink(number, message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => noted.mutate(topic)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="h-3 w-3" />
                  {t("Open WhatsApp", "افتح واتساب")}
                </a>
              ) : (
                <p className="text-xs text-foreground/70">{t("Write the message first.", "اكتب الرسالة أول.")}</p>
              )}
              {noted.isError && (
                <p className="text-xs text-[var(--ink-amber)]">
                  {t(
                    "WhatsApp opened. The question may not be on the shop's timeline:",
                    "واتساب انفتح. ممكن السؤال ما انكتب بسجل المتجر:",
                  )}{" "}
                  {noted.error.message}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
