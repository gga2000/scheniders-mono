"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useIsBookingStore } from "@/hooks/use-bookings";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { useSellsWholesale } from "@/hooks/use-tenant";
import { NAV_SECTIONS, type NavItem } from "@/lib/nav-sections";
import { isAdminRole } from "@/lib/permissions";
import { filterNavSections } from "@/lib/route-permissions";

/** Only the links this user may open: the same rules PageGuard enforces. Shared by the sidebar and the top search. */
export function useNavSections() {
    const { role, permissions } = useAuth();
    const prime = usePrimeConnection();
    // Known to be unlinked, not merely unanswered yet: an administrator links it on its page.
    const canLinkPrime = prime.checked && !prime.connected && isAdminRole(role);
    const bookingStore = useIsBookingStore();
    const wholesale = useSellsWholesale();
    return useMemo(
        () =>
            filterNavSections(NAV_SECTIONS, role, permissions).filter((section) => section.titleKey !== "nav.groupWholesale" || wholesale).map((section) => ({
                ...section,
                items: section.items.flatMap((item): NavItem[] => {
                    if (item.href === "/bookings") return bookingStore ? [item] : [];
                    if (item.href === "/prime" && !prime.connected) return canLinkPrime ? [{ ...item, mark: "nav.primeLink" }] : [];
                    return [item];
                }),
            })),
        [role, permissions, prime.connected, canLinkPrime, bookingStore, wholesale],
    );
}
