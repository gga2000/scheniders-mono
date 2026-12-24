"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { answerLostWords } from "@/lib/answer-lost";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import { useConsoleLang, useT } from "@/lib/console-lang";
import {
  NEEDS_MONEY_KEY,
  NEEDS_MONEY_REASON_LABELS,
  NEEDS_MONEY_REASON_LABELS_AR,
  moneyReminderText,
  type NeedsMoneyReason,
  type NeedsMoneyShop,
} from "@/lib/needs-money";

/**
 * A payment reminder from Needs money (money desk n2): a ready Iraqi Arabic
 * message for the shop's main reason, with its own figures, which staff may
 * edit, then open in WhatsApp on the owner's number. Opening it notes the
 * reminder on the shop's timeline (money_reminder); a note that fails says
 * so and never stops the message.
 */
export function MoneyReminder({ row }: { row: NeedsMoneyShop }) {
  const t = useT();
  const ar = useConsoleLang() === "ar";
  const queryClient = useQueryClient();
  const saveOnce = useSaveOnce();
  const [reason, setReason] = useState<NeedsMoneyReason>(row.reasons[0] ?? "debt");
  const [text, setText] = useState(() => moneyReminderText(row.reasons[0] ?? "debt", row));
  const number = ownerWhatsAppNumber(row.contact_phone);
  const noted = useMutation({
    mutationFn: (sent: NeedsMoneyReason) =>
      saveOnce<unknown>(
        "/api/money-desk/reminder",
        { tenant_id: row.tenant_id, reason: sent },
        ar ? answerLostWords("سجل المتجر", "ar") : answerLostWords("the shop's timeline"),
        t("Please try again.", "جرّب مرة ثانية."),
      ),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: NEEDS_MONEY_KEY });
    },
  });
  const pick = (next: NeedsMoneyReason) => {
    setReason(next);
    setText(moneyReminderText(next, row));
    noted.reset();
  };
  const message = text.trim();

  if (number === null) {
    return (
      <p className="text-[13px] text-foreground/70" data-testid="money-reminder">
        {t("No owner phone on file", "ماكو رقم صاحب المتجر")}
      </p>
    );
  }

  return (
    <section className="space-y-2" aria-label={t("Payment reminder", "تذكير بالدفع")} data-testid="money-reminder">
      {row.reasons.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {row.reasons.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={reason === option}
              onClick={() => pick(option)}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                reason === option
                  ? "border-foreground bg-foreground text-background"
                  : "border-[var(--card-border)] text-foreground hover:bg-foreground/5",
              )}
            >
              {(ar ? NEEDS_MONEY_REASON_LABELS_AR : NEEDS_MONEY_REASON_LABELS)[option]}
            </button>
          ))}
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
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
          onClick={() => noted.mutate(reason)}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <MessageCircle className="h-3 w-3" aria-hidden />
          {t("Open WhatsApp", "افتح واتساب")}
        </a>
      ) : (
        <p className="text-xs text-foreground/70">{t("Write the message first.", "اكتب الرسالة أول.")}</p>
      )}
      {noted.isSuccess && <p className="text-xs text-foreground/70">{t("Noted on the shop's timeline.", "انكتب بسجل المتجر.")}</p>}
      {noted.isError && (
        <p className="text-xs text-[var(--ink-amber)]">
          {t(
            "WhatsApp opened. The reminder may not be on the shop's timeline:",
            "واتساب انفتح. ممكن التذكير ما انكتب بسجل المتجر:",
          )}{" "}
          {noted.error.message}
        </p>
      )}
    </section>
  );
}
