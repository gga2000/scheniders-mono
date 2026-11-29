import { Suspense } from "react";
import { PaymentsDesk } from "@/components/payments/payments-desk";

/**
 * Payments, the money desk (Fermi B3; Ali's yes 29 Nov): Receipts to check,
 * shops that need money, free days to give and today's money, one tab each
 * (components/payments). The open tab is read from the address, which a
 * static page reads inside Suspense.
 */
export default function PaymentsPage() {
  return (
    <Suspense>
      <PaymentsDesk />
    </Suspense>
  );
}
