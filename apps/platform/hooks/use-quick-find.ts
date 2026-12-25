"use client";

import { useMemo } from "react";
import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { useAuth } from "@/hooks/use-auth";
import { useNavSections } from "@/hooks/use-nav-sections";
import { usePermission } from "@/hooks/use-permission";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { PERMISSIONS, isAdminRole } from "@/lib/permissions";
import { quickFindEntries, type QuickFindEntry } from "@/lib/quick-find";
import { canAccessRoute } from "@/lib/route-permissions";

/** The actions, pages and settings this person may open from the top search. */
export function useQuickFind(): QuickFindEntry[] {
    const sections = useNavSections();
    const { role, permissions } = useAuth();
    const { can } = usePermission();
    const canCreateOrder = can(PERMISSIONS.CREATE_ORDERS);
    const canEditProducts = can(PERMISSIONS.EDIT_PRODUCTS);
    const canOpenSettings = canAccessRoute("/settings", role, permissions);
    const canSeeMoney = can(PERMISSIONS.VIEW_FINANCIALS);
    const prime = usePrimeConnection();
    // Known to be unlinked, not merely unanswered yet: an administrator links it on its page.
    const canLinkPrime = prime.checked && !prime.connected && isAdminRole(role);
    return useMemo(
        // Until the role is known the rules above keep only ungated links: offer nothing yet.
        () => (role ? quickFindEntries({ sections, canCreateOrder, canEditProducts, canOpenSettings, canSeeMoney, canLinkPrime, settingIcons: SETTINGS_SECTION_ICONS }) : []),
        [role, sections, canCreateOrder, canEditProducts, canOpenSettings, canSeeMoney, canLinkPrime],
    );
}
