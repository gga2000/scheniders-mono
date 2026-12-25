import { Check, Printer } from "lucide-react";
import { ToneChip } from "@/components/shared/kit";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount, formatDateKey, formatIQD } from "@/lib/format";
import { paySlip, payStanding, type StaffPayPerson } from "@/lib/staff-pay";
import { PersonLink } from "./person-face";

const QUIET = "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground";

interface StaffPayRowProps {
  person: StaffPayPerson;
  photo: string | null;
  /** Shops paying, as the month counts them now. */
  payers: number;
  slipHref: string;
  /** Mark it paid, or undo the mark: whichever the row's button says. */
  onPress: () => void;
}

/** "Paid 1 Jan", with the year once that is not this year. */
function paidWords(at: string): string {
  const day = dayOf(at);
  return `Paid ${formatDateKey(day, day.slice(0, 4) !== dayOf(new Date()).slice(0, 4))}`;
}

/** One person's month: the amount, how it is made, and whether it was paid. */
export function StaffPayRow({ person, photo, payers, slipHref, onPress }: StaffPayRowProps) {
  const standing = payStanding(person);
  const slip = paySlip(person, payers);
  const { payment } = person;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--card-border)] px-5 py-3">
      <div className="min-w-0 flex-1 basis-[200px]">
        <PersonLink
          person={{ id: person.id, display_name: person.name, email: "", avatar_url: photo }}
          note={person.active ? undefined : "No longer on the team"}
        />
      </div>
      <div className="text-right">
        <p className="text-[15px] font-semibold tabular-nums text-foreground">
          {standing === "changed" ? `Paid ${formatIQD(slip.total)}, now ${formatIQD(person.amount_iqd)}` : formatIQD(slip.total)}
        </p>
        <p className="text-[13px] tabular-nums text-foreground/70">
          {formatCount(slip.base)} + {formatCount(slip.perShop)} × {formatCount(slip.payers)} {slip.payers === 1 ? "shop" : "shops"}
          {payment && `, marked by ${payment.by}`}
        </p>
      </div>
      {payment && (
        <ToneChip tone={standing === "paid" ? "green" : "amber"} icon={Check} className="text-[13px]">
          {paidWords(payment.at)}
        </ToneChip>
      )}
      <a href={slipHref} target="_blank" rel="noopener" className={QUIET} aria-label={`Print the slip of ${person.name}`}>
        <Printer className="h-4 w-4" aria-hidden="true" />
        Slip
      </a>
      {payment ? (
        <button type="button" onClick={onPress} className={QUIET}>
          Undo
        </button>
      ) : (
        <button
          type="button"
          onClick={onPress}
          className="h-9 rounded-xl bg-[#1E1E1E] px-3.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90"
        >
          Mark as paid
        </button>
      )}
    </li>
  );
}
