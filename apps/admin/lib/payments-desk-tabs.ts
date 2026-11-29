/**
 * The money desk's tabs on Payments (Ali's yes 29 Nov, k2), in order, with
 * the id each one has in the address (?tab=). Receipts comes first and opens
 * when the address names no tab.
 */
export const PAYMENTS_DESK_TABS = [
  { id: "receipts", label: "Receipts" },
  { id: "needs-money", label: "Needs money" },
  { id: "give", label: "Give" },
  { id: "today", label: "Today" },
] as const;

export type PaymentsDeskTab = (typeof PAYMENTS_DESK_TABS)[number]["id"];

/** The tab an address asks for; Receipts for none, or for one the desk does not have. */
export function deskTabFrom(value: string | null): PaymentsDeskTab {
  return PAYMENTS_DESK_TABS.find((tab) => tab.id === value)?.id ?? "receipts";
}
