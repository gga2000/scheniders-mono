"use client";

import Link from "next/link";
import { ClockAlert } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { uncheckedWords, type DayReceipt } from "@/lib/money-close";

/** Over the button that closes the day, as long as one of its receipts waits: the money may be there and nobody has looked. */
export function CloseUnchecked({ receipts }: { receipts: DayReceipt[] }) {
  const t = useT();
  const words = uncheckedWords(receipts, useConsoleLang());
  if (!words) return null;
  return (
    <div className="grid justify-items-start gap-2.5 rounded-xl bg-amber-300/15 px-3 py-2.5" data-testid="close-unchecked">
      <p className="flex items-start gap-2 text-[13px] text-amber-200">
        <ClockAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span className="name-dir text-pretty">{words}</span>
      </p>
      <Link href="/payments" className="inline-flex h-9 items-center rounded-xl px-3 text-xs font-semibold text-white ring-1 ring-inset ring-white/30 transition-colors hover:bg-white/10">
        {t("Open the receipts", "افتح الوصولات")}
      </Link>
    </div>
  );
}
