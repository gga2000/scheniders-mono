"use client";

import { CheckCheck } from "lucide-react";
import { useT } from "@/lib/console-lang";

/** In place of the buttons of a receipt that left the list while it was open: what happened, and the way on. */
export function ReceiptGone({ onLeave }: { onLeave: () => void }) {
  const t = useT();
  return (
    <div className="space-y-2.5 rounded-xl bg-foreground/[0.04] p-3" data-testid="receipt-gone">
      <p className="flex items-start gap-1.5 text-[13px] font-semibold text-foreground">
        <CheckCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="name-dir">{t("This receipt is no longer waiting", "هذا الوصل ما عاد ينتظر")}</span>
      </p>
      <p className="text-[13px] text-foreground/70">
        {t("It was already decided, here or by a colleague, so there is nothing to do.", "انحسم من قبل، من هنا أو من زميل، فماكو شي تسويه.")}
      </p>
      <button
        type="button"
        onClick={onLeave}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-foreground px-3 py-2 text-[13px] font-semibold text-background hover:opacity-90"
      >
        {t("Go to the next one", "روح للي بعده")}
      </button>
    </div>
  );
}
