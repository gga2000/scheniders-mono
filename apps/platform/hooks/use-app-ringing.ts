"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { setAppDeviceAlerts } from "@/lib/android-app-client";
import { reportOrderError } from "@/lib/order-telemetry";
import { supabase } from "@/lib/supabase";

/** Whether the phone holding this Fermi app rings for new orders, for the settings on it (every teammate rings by default). */
export function useAppRinging(deviceId: string) {
    const { t } = useLanguage();
    /** Null: not read yet, or not linked to this person (signed in elsewhere since). */
    const [on, setOn] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);
    const [testing, setTesting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const { data, error } = await supabase
                .from("app_devices")
                .select("alerts_on")
                .eq("id", deviceId)
                .maybeSingle();
            if (error) throw error;
            if (!cancelled) setOn(data ? data.alerts_on : null);
        })().catch((err: unknown) => reportOrderError(err, { operation: "android-app-alerts-read" }));
        return () => {
            cancelled = true;
        };
    }, [deviceId]);

    const flip = async (next: boolean) => {
        setBusy(true);
        setOn(next);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error("no session");
            setOn(await setAppDeviceAlerts(deviceId, next, session.access_token));
        } catch (err) {
            setOn(!next);
            reportOrderError(err, { operation: "android-app-alerts-write" });
            toast.error(t("androidApp.ring.failed", "We couldn't save that. Try again."));
        } finally {
            setBusy(false);
        }
    };

    // Rings this phone through the real path (server, Firebase, the app's
    // new-orders channel), so a ring proves everything works end to end.
    const testRing = async () => {
        setTesting(true);
        try {
            const { data, error } = await supabase.rpc("send_app_test_ring", { p_device_id: deviceId });
            if (error) throw error;
            if (data) {
                toast.success(t("androidApp.ring.testSent", "Sent. Your phone rings in a few seconds."));
            } else {
                toast.error(t("androidApp.ring.testNotReady", "This phone can't ring yet. Close Fermi and open it again."));
            }
        } catch (err) {
            reportOrderError(err, { operation: "android-app-test-ring" });
            toast.error(t("androidApp.ring.testFailed", "We couldn't send the test. Try again."));
        } finally {
            setTesting(false);
        }
    };

    return { on, busy, testing, flip, testRing };
}
