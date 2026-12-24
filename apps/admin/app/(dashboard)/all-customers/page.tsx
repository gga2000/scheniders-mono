"use client";

import { AllCustomersPage } from "@/components/all-stores/all-customers-page";
import { SuperAdminOnly } from "@/components/all-stores/super-admin-only";

/**
 * «كل الزبائن» (build plan package 5, ideas 32-34): every shop's customers as
 * people, and one person's window across every shop. Super admins only.
 */
export default function Page() {
  return (
    <SuperAdminOnly title={{ en: "All customers", ar: "كل الزبائن" }}>
      <AllCustomersPage />
    </SuperAdminOnly>
  );
}
