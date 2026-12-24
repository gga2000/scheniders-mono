"use client";

import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { ErrorLine } from "@/components/merchants/detail/action-ui";
import { useStaffPayPaid } from "@/hooks/use-staff-pay";
import { formatIQD, formatMonth } from "@/lib/format";

interface PressOn {
  person: { id: string; name: string };
  /** "2026-12". */
  month: string;
  amount: number;
  /** The month's count of paying shops can still change. */
  running: boolean;
}

/** What was pressed on a person's month: mark it paid, or take a mark back. */
export type PaidPress = (PressOn & { kind: "mark" }) | (PressOn & { kind: "undo"; paymentId: string });

/** The step between the press and the record: it says again who, which month and how much. */
export function StaffPayDialog({ press, onClose }: { press: PaidPress | null; onClose: () => void }) {
  return (
    <Dialog open={press !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[440px] md:max-w-[440px]">
        {press && <Confirm press={press} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Confirm({ press, onClose }: { press: PaidPress; onClose: () => void }) {
  const { mark, undo } = useStaffPayPaid();
  const marking = press.kind === "mark";
  const pending = mark.isPending || undo.isPending;
  const month = formatMonth(press.month);

  function confirm() {
    if (pending) return;
    if (press.kind === "undo") {
      undo.mutate(press.paymentId, {
        onSuccess: () => {
          toast.success(`${press.person.name}'s ${month} is no longer marked as paid`);
          onClose();
        },
      });
      return;
    }
    mark.mutate(
      { person_id: press.person.id, month: press.month, amount_iqd: press.amount },
      {
        onSuccess: (answer) => {
          if (answer.duplicate) toast.info(`${press.person.name}'s ${month} was already marked as paid${answer.by ? ` by ${answer.by}` : ""}`);
          else toast.success(`${press.person.name}'s ${month} is marked as paid`);
          onClose();
        },
      },
    );
  }

  return (
    <>
      <DialogTitle className="text-[17px]">{marking ? "Mark as paid?" : "Undo the paid mark?"}</DialogTitle>
      <DialogDescription className="text-[13px] text-foreground/70">
        {marking
          ? "This writes down that you paid it. No money moves from here."
          : "The month goes back to waiting to be paid. The staff log keeps both presses."}
      </DialogDescription>
      <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1.5 rounded-xl bg-foreground/[0.04] px-4 py-3 text-[14px]">
        <dt className="text-foreground/70">Name</dt>
        <dd className="name-dir min-w-0 break-words text-right font-semibold text-foreground">{press.person.name}</dd>
        <dt className="text-foreground/70">Month</dt>
        <dd className="text-right font-semibold text-foreground">{month}</dd>
        <dt className="text-foreground/70">Amount</dt>
        <dd className="text-right text-[18px] font-semibold tabular-nums text-foreground">{formatIQD(press.amount)}</dd>
      </dl>
      {marking && press.running && (
        <p className="mt-3 text-[13px] text-foreground/80">
          {month} is not finished: if more shops pay, the line will say what was paid and what it comes to.
        </p>
      )}
      <div className="mt-3">
        <ErrorLine error={mark.error ?? undo.error} />
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className="h-10 rounded-xl px-4 text-[14px] font-semibold text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={pending}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] disabled:opacity-60 dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {marking ? "Mark as paid" : "Undo the mark"}
        </button>
      </div>
    </>
  );
}
