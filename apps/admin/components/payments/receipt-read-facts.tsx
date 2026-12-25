"use client";

import { Check, Loader2, ScanText, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateKey, formatIQD } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { CHECK_KEYS, checkWords, type CheckKey, type ReceiptRead } from "@/lib/receipt-reads";
import { METHOD_NAME } from "@/lib/topup-queue";
import { ToneChip } from "@/components/shared/kit";

/** What was read off the photo, each line with our own check on it: quiet when it is fine, red with the reason where to look. */
export function ReceiptReadFacts({ read }: { read: ReceiptRead }) {
  const t = useT();
  const lang = useConsoleLang();
  const { checks } = read;
  if (read.state === "reading") {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-foreground/70">
        <Loader2 className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" aria-hidden />
        {t("Reading the photo…", "دا نقرا الصورة…")}
      </p>
    );
  }
  if (read.state === "failed" || !checks) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-foreground/70">
        <ScanText className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {t("The photo could not be read. Check it yourself.", "ما كدرنا نقرا الصورة. افحصها بنفسك.")}
      </p>
    );
  }
  const none = t("Not on it", "ما مكتوب");
  const facts: Record<CheckKey, { label: string; value: string }> = {
    amount: { label: t("Amount", "المبلغ"), value: read.amount_iqd === null ? none : formatIQD(read.amount_iqd) },
    number: { label: t("Transfer no.", "رقم التحويل"), value: read.transfer_no ?? none },
    day: { label: t("Day", "اليوم"), value: read.paid_on ? formatDateKey(read.paid_on, true, lang) : none },
    account: { label: t("Sent to", "انرسل إلى"), value: read.to_account ?? none },
    real: { label: t("Photo", "الصورة"), value: read.app === "other" ? t("Another app", "تطبيق ثاني") : read.app ? METHOD_NAME[read.app] : none },
  };
  const wrong = CHECK_KEYS.filter((key) => !checks[key]).length;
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
          <ToneChip tone="red">{t(`Look at ${wrong} of ${CHECK_KEYS.length}`, `شوف ${wrong} من ${CHECK_KEYS.length}`)}</ToneChip>
        )}
      </div>
      <dl className="space-y-1.5 text-[13px]">
        {CHECK_KEYS.map((key) => {
          const ok = checks[key] === true;
          const words = checkWords(key, ok, lang);
          return (
            <div key={key} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2">
              <dt className="flex items-start gap-2 text-foreground/70">
                <span className={cn("mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full", ok ? "bg-emerald-500/20 text-[var(--ink-green)]" : "bg-red-500/15 text-[var(--ink-red)]")}>
                  {ok ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : <X className="h-3 w-3" strokeWidth={3} aria-hidden />}
                </span>
                {facts[key].label}
              </dt>
              <dd className="min-w-0 break-words tabular-nums">
                <bdi className="font-semibold text-foreground">{facts[key].value}</bdi>
                {ok ? (
                  <span className="sr-only">, {words}</span>
                ) : (
                  <span className="name-dir block font-medium text-[var(--ink-red)]">{(key === "real" && read.doubt) || words}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
