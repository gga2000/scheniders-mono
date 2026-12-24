"use client";

import { Printer } from "lucide-react";
import { LoadError } from "@/components/shared/load-error";
import { SkeletonRows } from "@/components/shared/kit";
import { StaleLine } from "@/components/shared/stale-line";
import { useStaffPayMonth } from "@/hooks/use-staff-pay";
import { paySlip } from "@/lib/staff-pay";
import { formatMonth } from "@/lib/format";
import { StaffPaySlip } from "./staff-pay-slip";

/** The month's slips, one a page, with the button that prints them. */
export function StaffPaySlips({ month, personId }: { month: string; personId: string | null }) {
  const read = useStaffPayMonth(month);
  const slips = (read.data?.people ?? []).filter((person) => (personId === null || person.id === personId) && (person.payment ?? person.amount_iqd > 0));

  return (
    <main className="min-h-screen bg-background text-foreground print:bg-white">
      <div className="mx-auto max-w-[680px] px-4 py-6 print:max-w-none print:p-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-[17px] font-semibold">Pay slips, {formatMonth(month)}</h1>
            {read.data && <p className="text-[13px] text-foreground/70">{slips.length === 1 ? "1 slip" : `${slips.length} slips, one a page`}</p>}
          </div>
          {slips.length > 0 && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1E1E1E] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print
            </button>
          )}
        </div>
        {/* Paper must never carry numbers known to be old without saying so on the screen first. */}
        <StaleLine read={read} what="the slips" className="mb-4 print:hidden" />
        {read.isLoading ? (
          <SkeletonRows count={2} row="h-56" />
        ) : !read.data ? (
          <LoadError what="the slips" error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} />
        ) : slips.length === 0 ? (
          <p className="pastel-card p-6 text-[14px]">There is no staff pay to print for {formatMonth(month)}.</p>
        ) : (
          slips.map((person) => <StaffPaySlip key={person.id} name={person.name} slip={paySlip(person, read.data.payers)} month={month} final={read.data.final} />)
        )}
      </div>
    </main>
  );
}
