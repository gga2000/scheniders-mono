"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { isStaffReason, STAFF_REASON_MAX, STAFF_REASON_TOO_SHORT, STAFF_REASON_TOO_SHORT_AR } from "@/lib/billing-lock-tools";
import { useT } from "@/lib/console-lang";

interface StaffReasonInputProps {
  value: string;
  onChange: (value: string) => void;
  /** What the reason is for, shown as the placeholder. */
  placeholder?: string;
  className?: string;
  /** More than one line, for a reason the shop itself will read. */
  rows?: number;
}

/**
 * The reason a staff member gives for a staff step (extend a trial, more
 * store orders, a plan move, a pause). It is saved in the activity log with
 * the action; the action waits until it has at least 3 letters (isStaffReason).
 * Once something is typed that is too short, the input says the rule under
 * itself, so no form leaves its button grey with nothing said (round 19: only
 * 2 of 12 forms said it, and "Qi 4471" has only 2 letters).
 */
export function StaffReasonInput({
  value,
  onChange,
  placeholder,
  className,
  rows = 1,
}: StaffReasonInputProps) {
  const t = useT();
  const ruleId = useId();
  const short = value.trim() !== "" && !isStaffReason(value);
  const field = {
    "aria-label": t("Reason", "السبب"),
    "aria-invalid": short || undefined,
    "aria-describedby": short ? ruleId : undefined,
    maxLength: STAFF_REASON_MAX,
    value,
    placeholder: placeholder ?? t("Reason (saved in the log)", "السبب (ينحفظ بالسجل)"),
    className:
      "name-dir w-full resize-none rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] text-foreground outline-none placeholder:text-foreground/60 focus:border-foreground/40 disabled:cursor-wait disabled:opacity-60",
  };
  return (
    <span className={cn("block", className)}>
      {rows > 1 ? (
        <textarea {...field} rows={rows} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type="text" {...field} onChange={(e) => onChange(e.target.value)} />
      )}
      {short && (
        <span id={ruleId} className="name-dir mt-1 block text-[13px] leading-snug text-foreground/70">
          {t(STAFF_REASON_TOO_SHORT, STAFF_REASON_TOO_SHORT_AR)}
        </span>
      )}
    </span>
  );
}
