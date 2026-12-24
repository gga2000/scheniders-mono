import { z } from "zod";
import { monthOf } from "@/lib/baghdad-day";

/**
 * The build plan's package 7: eight ideas Ali approved, each built only when
 * the number that makes it useful is reached. System status shows every
 * number, so nobody has to remember. The counts come from admin_build_gates.
 */

const count = z.coerce.number().int().nonnegative();

export const gatesSchema = z.object({
  /** Shops inside a month they paid for, without ours and the demo. */
  paying: count,
  /** Shops that signed up and did not leave. */
  shops: count,
  couriers: count,
  first_paid_at: z.string().nullable(),
});
export type GateCounts = z.infer<typeof gatesSchema>;

export interface Gate {
  key: "paying" | "month" | "couriers" | "shops";
  value: number;
  target: number;
  /** What is waited for: [English, Arabic]. */
  what: readonly [string, string];
  /** The approved ideas behind it. */
  ideas: ReadonlyArray<readonly [string, string]>;
}

/** Whole calendar months (Baghdad) that passed since the first payment, not counting the month it came in: the month sheet needs one. */
export function fullPayingMonths(firstPaidAt: string | null, nowMs: number): number {
  if (firstPaidAt === null) return 0;
  const index = (ms: number) => {
    const [year = 0, month = 0] = monthOf(ms).split("-").map(Number);
    return year * 12 + month;
  };
  return Math.max(0, index(nowMs) - index(Date.parse(firstPaidAt)) - 1);
}

export function buildGates(counts: GateCounts, nowMs: number): Gate[] {
  return [
    {
      key: "paying",
      value: counts.paying,
      target: 30,
      what: ["Paying shops", "متاجر تدفع"],
      ideas: [
        ["Renewal calendar", "تقويم التجديد"],
        ["What shops ask for", "شنو تطلب المتاجر"],
        ["Early warning calls", "مكالمات قبل المشكلة"],
        ["One question a month", "سؤال واحد بالشهر"],
        ["What each shop costs us", "شكد يكلفنا كل متجر"],
      ],
    },
    {
      key: "month",
      value: Math.min(1, fullPayingMonths(counts.first_paid_at, nowMs)),
      target: 1,
      what: ["Full month with a paying shop", "شهر كامل بيه متجر يدفع"],
      ideas: [["Month sheet", "ورقة الشهر"]],
    },
    {
      key: "couriers",
      value: counts.couriers,
      target: 2,
      what: ["Couriers linked", "شركات توصيل مربوطة"],
      ideas: [["Courier desk", "مكتب التوصيل"]],
    },
    {
      key: "shops",
      value: counts.shops,
      target: 100,
      what: ["Shops", "متاجر"],
      ideas: [["Risky products watch", "مراقبة المنتجات الخطرة"]],
    },
  ];
}
