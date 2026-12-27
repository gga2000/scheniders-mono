"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useNavSections } from "@/hooks/use-nav-sections";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import type { QuickFindAccess } from "@/lib/quick-find";
import { canAccessRoute } from "@/lib/route-permissions";

/**
 * What this person may open from the top search. Null until their role is
 * known: before that the rules let only ungated links through.
 */
export function useQuickFindAccess(): Omit<QuickFindAccess, "settingIcons"> | null {
    const sections = useNavSections();
    const { role, permissions } = useAuth();
    const { can } = usePermission();
    const canCreateOrder = can(PERMISSIONS.CREATE_ORDERS);
    const canEditProducts = can(PERMISSIONS.EDIT_PRODUCTS);
    const canOpenSettings = canAccessRoute("/settings", role, permissions);
    const canSeeMoney = can(PERMISSIONS.VIEW_FINANCIALS);
    return useMemo(
        () => (role ? { sections, canCreateOrder, canEditProducts, canOpenSettings, canSeeMoney } : null),
        [role, sections, canCreateOrder, canEditProducts, canOpenSettings, canSeeMoney],
    );
}
