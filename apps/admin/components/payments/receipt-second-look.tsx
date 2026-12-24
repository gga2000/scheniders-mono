"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, Undo2 } from "lucide-react";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatIQD, formatWhen } from "@/lib/format";
import type { ReceiptRead, SecondLook } from "@/lib/receipt-reads";
import { REJECT_REASON_MAX } from "@/lib/topup-queue";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { ReceiptFile } from "./receipt-file";
import { ReceiptReadFacts } from "./receipt-read-facts";

/** One receipt that was added by itself: a person looks at it, and keeps it or takes the money back. */
export function ReceiptSecondLook({ read, now, saving, onLook }: { read: ReceiptRead; now: number; saving: boolean; onLook: (look: SecondLook) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const [wrong, setWrong] = useState(false);
  const [reason, setReason] = useState("");
  const reasonOk = isStaffReason(reason) && reason.trim().length <= REJECT_REASON_MAX;
  const amount = formatIQD(read.asked_iqd);
  return (
    <div className="pastel-card flex flex-wrap items-start gap-4 p-4" data-testid="second-look">
      <div className="h-64 w-48 shrink-0">
        <ReceiptFile row={read} />
      </div>
      <div className="grid min-w-[16rem] flex-1 grid-cols-1 gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/merchants/${read.tenant_id}`} className="name-dir text-sm font-semibold text-foreground hover:underline">
            {read.business_name ?? t("Shop", "متجر")}
          </Link>
          {read.display_id && <span className="text-[13px] tabular-nums text-foreground/70">#{read.display_id}</span>}
        </div>
        <p className="text-sm text-foreground">
          <bdi className="font-bold tabular-nums">{amount}</bdi> {t("added by itself", "انضاف وحده")}{" "}
          {read.credited_at && formatWhen(read.credited_at, new Date(now), lang)}
        </p>
        <ReceiptReadFacts read={read} />
      </div>
      <div className="flex w-64 flex-col gap-2">
        {wrong ? (
          <>
            <StaffReasonInput rows={3} value={reason} onChange={setReason} placeholder={t("What is wrong? The shop will read this", "شنو الغلط؟ المتجر راح يقرا هذا")} />
            <div className="flex justify-end gap-1.5">
              <button type="button" onClick={() => setWrong(false)} className="rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-[13px]">
                {t("Back", "رجوع")}
              </button>
              <button
                type="button"
                disabled={!reasonOk || saving}
                onClick={() => onLook({ ok: false, reason: reason.trim() })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-800 disabled:opacity-40"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                {t(`Take back ${amount}`, `رجّع ${amount}`)}
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => onLook({ ok: true })}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-foreground px-3 py-2 text-[13px] font-semibold text-background hover:opacity-90 disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              {t("The money arrived", "الفلوس وصلت")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setWrong(true)}
              className="rounded-lg border border-[var(--card-border)] px-3 py-2 text-[13px] font-semibold text-[var(--ink-red)] hover:bg-red-500/10"
            >
              {t("Something is wrong", "اكو شي غلط")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
