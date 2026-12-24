"use client";

import { Check, Loader2, ScanText, X } from "lucide-react";
import { formatDateKey, formatIQD } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { checkLines, type ReceiptRead } from "@/lib/receipt-reads";
import { ToneChip } from "@/components/shared/kit";

const APP_LABEL = { zain_cash: "Zain Cash", qi_card: "Qi Card" } as const;

/** What was read off the photo, and our five checks on it: green is fine, red is where to look. */
export function ReceiptReadFacts({ read }: { read: ReceiptRead }) {
  const t = useT();
  const lang = useConsoleLang();
  if (read.state === "reading") {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-foreground/70">
        <Loader2 className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" />
        {t("Reading the photo...", "دا ننقرا الصورة...")}
      </p>
    );
  }
  if (read.state === "failed" || !read.checks) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-foreground/70">
        <ScanText className="h-3.5 w-3.5 shrink-0" />
        {t("The photo could not be read. Check it yourself.", "ما كدرنا نقرا الصورة. افحصها بنفسك.")}
      </p>
    );
  }
  const none = t("Not on it", "ما مكتوب");
  const facts = [
    { label: t("App", "التطبيق"), value: read.app === "other" ? t("Another app", "تطبيق ثاني") : read.app ? APP_LABEL[read.app] : none },
    { label: t("Amount", "المبلغ"), value: read.amount_iqd === null ? none : formatIQD(read.amount_iqd) },
    { label: t("Transfer no.", "رقم التحويل"), value: read.transfer_no ?? none },
    { label: t("Day", "اليوم"), value: read.paid_on ? formatDateKey(read.paid_on, true, lang) : none },
    { label: t("Sent to", "انرسل إلى"), value: read.to_account ?? none },
  ];
  return (
    <section aria-label={t("Read from the photo", "انقرا من الصورة")} className="grid grid-cols-1 gap-2.5 rounded-xl bg-foreground/[0.04] p-3" data-testid="receipt-read">
      <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0">
            <dt className="text-[13px] text-foreground/70">{fact.label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">
              <bdi>{fact.value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-1.5">
        {checkLines(read.checks, lang).map((line) => (
          <ToneChip key={line.key} tone={line.ok ? "green" : "red"} icon={line.ok ? Check : X}>
            {line.text}
          </ToneChip>
        ))}
      </div>
      {read.doubt && <p className="name-dir text-[13px] text-[var(--ink-red)]">{read.doubt}</p>}
    </section>
  );
}
