"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Lock, Printer, Users } from "lucide-react";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { EmptyState, SkeletonRows } from "@/components/shared/kit";
import { useStaffPayMonth } from "@/hooks/use-staff-pay";
import { monthOf } from "@/lib/baghdad-day";
import { formatCount, formatIQD, formatMonth } from "@/lib/format";
import { BONUS_BASE_IQD, BONUS_PER_PAYER_IQD } from "@/lib/paying-merchants";
import { payMonths, type StaffPayMonth, type StaffPayPerson } from "@/lib/staff-pay";
import type { AdminEmployee } from "@/types/leads";
import { StaffPayDialog, type PaidPress } from "./staff-pay-dialog";
import { StaffPayRow } from "./staff-pay-row";

const STEP =
  "flex h-9 w-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-foreground/5 disabled:text-foreground/30 disabled:hover:bg-transparent";

/** The printable page of a month's slips: everyone's, or one person's. */
function slipsHref(month: string, person?: string): string {
  return `/staff-pay-slips?month=${month}${person ? `&person=${person}` : ""}`;
}

/** "12 shops paying at the end of Nov 2026", and that it can still move while the month runs. */
function payersLine(pay: StaffPayMonth): string {
  const shops = `${formatCount(pay.payers)} ${pay.payers === 1 ? "shop" : "shops"}`;
  return pay.final ? `${shops} paying at the end of ${formatMonth(pay.month)}` : `${shops} paying so far`;
}

/**
 * Team > Commissions for a super admin: each person's staff pay, one Baghdad
 * month at a time, with "Mark as paid". Opens on this month; a month to come
 * cannot be picked.
 */
export function StaffPayPanel({ employees }: { employees: readonly AdminEmployee[] }) {
  const [thisMonth] = useState(() => monthOf(new Date()));
  const [month, setMonth] = useState(thisMonth);
  const [press, setPress] = useState<PaidPress | null>(null);
  const read = useStaffPayMonth(month);

  const months = payMonths(thisMonth);
  const at = months.indexOf(month);
  const people = read.data?.people ?? [];
  const toPay = people.reduce((sum, p) => sum + (p.payment ? 0 : p.amount_iqd), 0);
  const paid = people.reduce((sum, p) => sum + (p.payment?.amount_iqd ?? 0), 0);

  function pressOn(person: StaffPayPerson) {
    const on = { person: { id: person.id, name: person.name }, month, running: read.data?.final === false };
    setPress(
      person.payment
        ? { ...on, kind: "undo", paymentId: person.payment.id, amount: person.payment.amount_iqd }
        : { ...on, kind: "mark", amount: person.amount_iqd },
    );
  }

  return (
    <section aria-label="Staff pay by month" className="pastel-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pb-3 pt-4">
        <div className="min-w-0 flex-1 basis-[260px]">
          <h2 className="flex flex-wrap items-center gap-x-2 text-[15px] font-semibold text-foreground">
            <Lock className="h-4 w-4 text-foreground/70" aria-hidden="true" />
            Staff pay by month
            <span className="text-[13px] font-normal text-foreground/70">Only super admins see this box</span>
          </h2>
          <p className="text-[13px] tabular-nums text-foreground/70">
            {read.data
              ? `${formatIQD(toPay)} to pay, ${formatIQD(paid)} paid. ${payersLine(read.data)}`
              : `Each person: ${formatIQD(BONUS_BASE_IQD)} plus ${formatIQD(BONUS_PER_PAYER_IQD)} for every paying shop`}
          </p>
        </div>
        <div className="flex items-center rounded-xl border border-[var(--card-border)]">
          <button type="button" className={STEP} aria-label="Month before" disabled={at >= months.length - 1} onClick={() => setMonth(months[at + 1])}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Month"
            className="h-9 bg-transparent px-1 text-center text-[14px] font-semibold text-foreground outline-none"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </select>
          <button type="button" className={STEP} aria-label="Month after" disabled={at <= 0} onClick={() => setMonth(months[at - 1])}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {people.length > 0 && (
          <a
            href={slipsHref(month)}
            target="_blank"
            rel="noopener"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--card-border)] px-3 text-[14px] font-semibold text-foreground transition-colors hover:bg-foreground/5"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print a slip each
          </a>
        )}
      </div>

      <StaleLine read={read} what="this month's staff pay" className="mx-5 mb-3" />
      {read.isLoading ? (
        <div className="px-5 pb-5">
          <SkeletonRows count={3} row="h-14" />
        </div>
      ) : !read.data ? (
        <LoadError compact what="this month's staff pay" error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} />
      ) : people.length === 0 ? (
        <EmptyState icon={Users} title={`No staff in ${formatMonth(month)}`}>
          Staff pay counts the support staff on the team at the month&apos;s end.
        </EmptyState>
      ) : (
        <ul>
          {people.map((person) => (
            <StaffPayRow
              key={`${month}-${person.id}`}
              person={person}
              photo={employees.find((e) => e.id === person.id)?.avatar_url ?? null}
              payers={read.data.payers}
              slipHref={slipsHref(month, person.id)}
              onPress={() => pressOn(person)}
            />
          ))}
        </ul>
      )}
      <StaffPayDialog press={press} onClose={() => setPress(null)} />
    </section>
  );
}
