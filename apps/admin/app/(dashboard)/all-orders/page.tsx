"use client";

import { AllOrdersPage } from "@/components/all-stores/all-orders-page";
import { SuperAdminOnly } from "@/components/all-stores/super-admin-only";

/**
 * «كل الطلبات» (build plan package 5, idea 31): every shop's orders as they
 * come in. Super admins only.
 */
export default function Page() {
  return (
    <SuperAdminOnly title={{ en: "All orders", ar: "كل الطلبات" }}>
      <AllOrdersPage />
    </SuperAdminOnly>
  );
}
