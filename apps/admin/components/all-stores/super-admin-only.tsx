"use client";

import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/shared/kit";
import { useAdminAuth, useCan } from "@/hooks/use-admin-auth";

/**
 * The All stores pages open for super admins only (view_all_stores): every
 * shop's customers are on them. Another login gets one plain line and no
 * request is made; the routes refuse it as well.
 */
export function SuperAdminOnly({ children }: { children: ReactNode }) {
  const can = useCan();
  const { role } = useAdminAuth();
  // The role is read after the page: say nothing until it is known.
  if (role === null) return null;
  if (!can("view_all_stores")) {
    return (
      <div className="p-4 md:p-6">
        <EmptyState icon={Lock} title="This page is for super admins">
          It shows every shop&apos;s orders and customers in one place, so only a super admin can open it.
        </EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}
