import type { PaySlip } from "@/lib/staff-pay";
import { formatCount, formatDateKey, formatMonth } from "@/lib/format";

const money = (amount: number) => `${formatCount(amount)} د.ع`;

interface StaffPaySlipProps {
  name: string;
  slip: PaySlip;
  /** "2026-12". */
  month: string;
  /** False while the month's count of paying shops can still change. */
  final: boolean;
}

/**
 * One person's pay slip, for paper: Arabic and right to left, the one place
 * the console lays a page out that way (printed documents).
 */
export function StaffPaySlip({ name, slip, month, final }: StaffPaySlipProps) {
  const rows = [
    { label: "الراتب الثابت", how: "", amount: slip.base },
    { label: "عن كل متجر مشترك", how: `${formatCount(slip.payers)} × ${formatCount(slip.perShop)}`, amount: slip.payers * slip.perShop },
  ];
  return (
    <article
      dir="rtl"
      lang="ar"
      className="mb-5 break-after-page rounded-2xl bg-white p-8 text-right text-black shadow-sm last:mb-0 last:break-after-auto print:mb-0 print:rounded-none print:shadow-none"
    >
      <header className="flex items-baseline justify-between border-b-2 border-black pb-3">
        <p className="text-[22px] font-bold">Fermi</p>
        <p className="text-[16px] font-semibold">وصل راتب</p>
      </header>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-[15px]">
        <dt>الاسم</dt>
        <dd className="break-words font-semibold">
          <bdi>{name}</bdi>
        </dd>
        <dt>الشهر</dt>
        <dd className="font-semibold">{formatMonth(month, true, "ar")}</dd>
      </dl>
      <table className="mt-5 w-full text-[14px]">
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-neutral-300 align-baseline">
              <td className="py-2">{row.label}</td>
              <td className="whitespace-nowrap px-3 py-2 tabular-nums text-neutral-700">
                <bdi>{row.how}</bdi>
              </td>
              <td className="whitespace-nowrap py-2 text-left tabular-nums">{money(row.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="text-[17px] font-bold">
            <td className="pt-3" colSpan={2}>
              المجموع
            </td>
            <td className="whitespace-nowrap pt-3 text-left tabular-nums">{money(slip.total)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-6 inline-block rounded-lg border-2 border-black px-4 py-2 text-[15px] font-bold">
        {slip.paidOn ? `مدفوع يوم ${formatDateKey(slip.paidOn, true, "ar")}` : final ? "بعده ما مدفوع" : "بعده ما مدفوع، والشهر بعده ما خلص"}
      </p>
    </article>
  );
}
