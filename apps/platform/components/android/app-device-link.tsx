"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { captureAppLaunchFragment, readPendingAppLink, registerAppDevice } from "@/lib/android-app-client";
import { reportOrderError } from "@/lib/order-telemetry";

/**
 * Links the Fermi Android app to whoever is signed in, so new orders ring this
 * phone. Does nothing in a browser. Render once, in the root layout.
 *
 * The app's launch hash is captured on the first render, before any redirect
 * to /login can drop it. Linking runs once someone is signed in, and again when
 * they switch store, so the phone rings for the store they are working in.
 */
export function AppDeviceLink() {
    const { user, tenantId } = useAuth();
    // Captured during the first client render on purpose: a later effect could
    // run after the sign-in redirect replaced the address.
    useState(() => {
        captureAppLaunchFragment();
        return null;
    });

    useEffect(() => {
        if (!user?.id || !tenantId) return;
        const link = readPendingAppLink();
        if (!link) return;
        let cancelled = false;
        void (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (cancelled || !session) return;
            await registerAppDevice(link, session.access_token);
        })().catch((err: unknown) => reportOrderError(err, { operation: "android-app-link" }));
        return () => {
            cancelled = true;
        };
    }, [user?.id, tenantId]);

    return null;
}
