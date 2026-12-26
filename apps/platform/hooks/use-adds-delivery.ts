"use client";

import { useCallback } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { readSetting, useSettings } from "@/hooks/use-settings";
import { isAdminRole } from "@/lib/permissions";

/**
 * Whether the shop adds its delivery price to an order typed by hand by
 * itself. It does until the shop switches it off, once for all orders,
 * because its prices include delivery already (Ali, 25 Dec). `known` is false
 * until the shop's choice is read, so no delivery is added to an order of a
 * shop that said no. app_settings takes writes from the shop's admins only,
 * so `canChange` is false for everyone else.
 */
export function useAddsDelivery() {
    const { settings, loaded, updateSetting } = useSettings();
    const { role } = useAuth();
    const adds = readSetting(settings, "typed_orders").add_delivery !== false;
    // Other fields of the stored value are kept, as every setting write does.
    const setAdds = useCallback(
        (next: boolean) => updateSetting("typed_orders", { ...readSetting(settings, "typed_orders"), add_delivery: next }),
        [settings, updateSetting],
    );
    return { known: loaded, adds, setAdds, canChange: isAdminRole(role) };
}
