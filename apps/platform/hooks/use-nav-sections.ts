"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useIsBookingStore } from "@/hooks/use-bookings";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { NAV_SECTIONS } from "@/lib/nav-sections";
import { filterNavSections } from "@/lib/route-permissions";

/** Only the links this user may open: the same rules PageGuard enforces. Shared by the sidebar and the top search. */
export function useNavSections() {
    const { role, permissions } = useAuth();
    const prime = usePrimeConnection();
    const bookingStore = useIsBookingStore();
    return useMemo(
        () =>
            filterNavSections(NAV_SECTIONS, role, permissions).map((section) => ({
                ...section,
                items: section.items.filter(
                    (item) => (item.href !== "/prime" || prime.connected) && (item.href !== "/bookings" || bookingStore),
                ),
            })),
        [role, permissions, prime.connected, bookingStore],
    );
}
