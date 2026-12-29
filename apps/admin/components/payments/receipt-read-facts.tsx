"use client";

import { Check, Loader2, ScanText, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateKey, formatIQD } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { CHECK_KEYS, readLines, type CheckKey, type ReceiptRead } from "@/lib/receipt-reads";
import { METHOD_NAME } from "@/lib/topup-queue";
import { ToneChip } from "@/components/shared/kit";

/**
 * What was read off the photo, each line with our own check on it: quiet when
 * it is fine, red with the reason where to look. `onChangeNumber`: the number
 * is saved as it was read, and this opens the box to change it.
 */
export function ReceiptReadFacts({ state, read, onChangeNumber }: { state: ReceiptRead["state"]; read?: ReceiptRead; onChangeNumber?: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  if (state !== "read" || !read?.checks) {
    const Icon = state === "reading" ? Loader2 : ScanText;
    return (
      <p className="flex items-start gap-2 rounded-xl bg-foreground/[0.04] p-3 text-[13px] text-foreground/80" data-testid="receipt-not-read">
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0 text-foreground/70", state === "reading" && "motion-safe:animate-spin")} aria-hidden />
        <span className="name-dir">
          {state === "reading"
            ? t("Reading the photo. In a hurry? Type the transfer no. yourself.", "دا نقرا الصورة. مستعجل؟ اكتب رقم التحويل بإيدك.")
            : t("This photo was not read. Check it yourself and type its transfer number.", "ما انقرت هالصورة. افحصها بنفسك واكتب رقم التحويل بإيدك.")}
        </span>
      </p>
    );
  }
  // Null: the photo does not show it, or not clearly.
  const facts: Record<CheckKey, { label: string; value: string | null }> = {
    amount: { label: t("Amount", "المبلغ"), value: read.amount_iqd === null ? null : formatIQD(read.amount_iqd) },
    number: { label: t("Transfer no.", "رقم التحويل"), value: read.transfer_no },
    day: { label: t("Date", "التاريخ"), value: read.paid_on ? formatDateKey(read.paid_on, true, lang) : null },
    account: { label: t("Sent to", "انرسل إلى"), value: read.to_account },
    real: { label: t("Looks like", "شكل الوصل"), value: read.app === "other" ? t("Another app", "تطبيق ثاني") : read.app ? METHOD_NAME[read.app] : null },
  };
  const lines = readLines(read, lang);
  const wrong = lines.filter((line) => line.good === null).length;
  return (
    <section aria-label={t("Read from the photo", "انقرا من الصورة")} className="space-y-2.5 rounded-xl bg-foreground/[0.04] p-3" data-testid="receipt-read">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
          <ScanText className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {t("Read from the photo", "انقرا من الصورة")}
        </h4>
        {wrong === 0 ? (
          <ToneChip tone="green">{t("Every check is fine", "كل الفحوصات تمام")}</ToneChip>
        ) : (
          <ToneChip tone="red">{t(`${wrong} of ${CHECK_KEYS.length} in doubt`, `${wrong} من ${CHECK_KEYS.length} بيها شك`)}</ToneChip>
        )}
      </div>
      <dl className="space-y-1.5 text-[13px]">
        {lines.map(({ key, good, wrong }) => {
          const ok = good !== null;
          const { label, value } = facts[key];
          return (
            <div key={key} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2">
              <dt className="flex items-start gap-2 text-foreground/70">
                <span className={cn("mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full", ok ? "bg-emerald-500/20 text-[var(--ink-green)]" : "bg-red-500/15 text-[var(--ink-red)]")}>
                  {ok ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : <X className="h-3 w-3" strokeWidth={3} aria-hidden />}
                </span>
                {label}
              </dt>
              <dd className="min-w-0 break-words tabular-nums">
                {value !== null && <bdi className="font-semibold text-foreground">{value}</bdi>}
                {key === "number" && onChangeNumber && (
                  <button type="button" onClick={onChangeNumber} className="ms-2 rounded text-xs font-semibold text-foreground/70 underline underline-offset-4 hover:text-foreground">
                    {t("Change", "غيّره")}
                  </button>
                )}
                {ok && <span className="sr-only">, {good}</span>}
                {wrong.map((words) => (
                  <span key={words} className="name-dir block font-medium text-[var(--ink-red)]">
                    {words}
                  </span>
                ))}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
