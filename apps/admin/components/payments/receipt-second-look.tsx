"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, Undo2 } from "lucide-react";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatIQD, formatWhen } from "@/lib/format";
import type { ReceiptRead, SecondLook } from "@/lib/receipt-reads";
import { METHOD_NAME, REJECT_REASON_MAX } from "@/lib/topup-queue";
import { cn } from "@/lib/utils";
import { DARK_FILL, DEAD_BUTTON } from "@/components/shared/kit";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { ReceiptFile } from "./receipt-file";
import { ReceiptGone } from "./receipt-gone";
import { ReceiptReadFacts } from "./receipt-read-facts";

const BUTTON = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold transition-colors";

/** The open receipt when it was added by itself: its photo beside what was read, and the one question left for a person. */
export function ReceiptSecondLook({
  read,
  now,
  saving,
  resting,
  gone,
  onLook,
  onLeave,
}: {
  read: ReceiptRead;
  now: number;
  saving: boolean;
  /** It opened by itself a moment ago: a press meant for the one before does nothing. */
  resting: boolean;
  /** A colleague looked at it while it was open. */
  gone: boolean;
  onLook: (look: SecondLook) => void;
  onLeave: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [wrong, setWrong] = useState(false);
  const [reason, setReason] = useState("");
  const reasonOk = isStaffReason(reason) && reason.trim().length <= REJECT_REASON_MAX;
  const amount = formatIQD(read.asked_iqd);
  const app = METHOD_NAME[read.method];
  const name = read.business_name ?? t("Shop", "متجر");
  return (
    <article className="pastel-card p-4" aria-label={name} data-testid="second-look">
      <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="h-[max(26rem,calc(100vh-20rem))] md:sticky md:top-4">
          <ReceiptFile row={read} />
        </div>
        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Link href={`/merchants/${read.tenant_id}`} className="name-dir break-words text-[15px] font-semibold text-foreground hover:underline">
                {name}
              </Link>
              {read.display_id && <span className="text-[13px] tabular-nums text-foreground/70">#{read.display_id}</span>}
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
              <bdi className="text-2xl font-bold tabular-nums text-foreground">{amount}</bdi>
              <span className="name-dir text-foreground/70">
                {t("with", "عن طريق")} {app}
                {read.credited_at && <> · {t("added automatically", "انضاف وحده")} {formatWhen(read.credited_at, new Date(now), lang)}</>}
              </span>
            </p>
          </div>
          <ReceiptReadFacts state="read" read={read} />
          <div className="border-t border-[var(--card-border)] pt-4">
            {gone && !saving ? (
              <ReceiptGone onLeave={onLeave} />
            ) : wrong ? (
              <div className="space-y-2.5">
                <StaffReasonInput rows={3} value={reason} onChange={setReason} placeholder={t("What is wrong? The shop will read this", "شنو الغلط؟ المتجر راح يقرا هذا")} />
                <div className="flex gap-2">
                  <button type="button" disabled={saving} onClick={() => setWrong(false)} className={cn(BUTTON, "border border-[var(--card-border)] hover:bg-foreground/5")}>
                    {t("Back", "رجوع")}
                  </button>
                  <button
                    type="button"
                    disabled={!reasonOk || saving}
                    aria-busy={saving}
                    onClick={() => onLook({ ok: false, reason: reason.trim() })}
                    className={cn(BUTTON, "flex-1 bg-rose-700 text-white hover:bg-rose-800", DEAD_BUTTON)}
                  >
                    {saving ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Undo2 className="h-4 w-4" />}
                    {t(`Take back ${amount}`, `اسحب ${amount}`)}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="name-dir text-sm font-semibold text-foreground">
                  {t(`Open ${app}. Is this transfer there, with the same amount?`, `افتح ${app}. التحويل موجود بيه، وبنفس المبلغ؟`)}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving || resting}
                    onClick={() => setWrong(true)}
                    className={cn(BUTTON, "border border-[var(--card-border)] text-[var(--ink-red)] hover:bg-red-500/10")}
                  >
                    {t("No, take it back", "لا، اسحب الفلوس")}
                  </button>
                  <button
                    type="button"
                    disabled={saving || resting}
                    aria-busy={saving || resting}
                    onClick={() => onLook({ ok: true })}
                    className={cn(BUTTON, DARK_FILL, "flex-1")}
                  >
                    {saving ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Check className="h-4 w-4" />}
                    {t("Yes, the money arrived", "إي، الفلوس وصلت")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
