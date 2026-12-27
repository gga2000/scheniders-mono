"use client";

import { useCallback } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { readSetting, useSettings } from "@/hooks/use-settings";
import { isAdminRole } from "@/lib/permissions";

/** "other" is the shop's own driver, or any company but Prime. */
export type DispatchCourier = "prime" | "other";

/**
 * Whether the desk's runs go with Prime: a linked Prime always does, and so
 * does a link not yet known (the Prime file is the safe default until the
 * server answers); otherwise the shop's pick decides.
 */
export function shipsWithPrime(prime: { checked: boolean; connected: boolean }, courier: DispatchCourier): boolean {
    return !prime.checked || prime.connected || courier !== "other";
}

/**
 * Who delivers the shop's orders, as the dispatch desk needs it: with "other"
 * a run hands out the labels PDF alone, with no Prime Excel file. A shop that
 * picked nothing starts there, since most new shops send their own driver
 * (Ali, 25 Dec), and a linked Prime always wins (the desk checks the link
 * itself). It is set in the ship dialog; app_settings takes writes from the
 * shop's admins only, so `canChange` is false for everyone else.
 */
export function useDispatchCourier() {
    const { settings, updateSetting } = useSettings();
    const { role } = useAuth();
    const courier: DispatchCourier = readSetting(settings, "dispatch").courier ?? "other";
    // Other fields of the stored value are kept, as every setting write does.
    const setCourier = useCallback(
        (next: DispatchCourier) => updateSetting("dispatch", { ...readSetting(settings, "dispatch"), courier: next }),
        [settings, updateSetting],
    );
    return { courier, setCourier, canChange: isAdminRole(role) };
}
