"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { BellRing, Smartphone } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage } from "@/components/providers/language-provider";
import { supabase } from "@/lib/supabase";
import { ANDROID_INSTALL_PATH } from "@/lib/android-app";
import { linkedAppDeviceId, setAppDeviceAlerts } from "@/lib/android-app-client";
import { reportOrderError } from "@/lib/order-telemetry";
import { toast } from "@/hooks/use-toast";

/**
 * The Android app in notification settings. Inside the app: this phone's own
 * "ring for new orders" switch (every teammate rings by default; each can mute
 * their own phone). Anywhere else: a QR to scan with the phone to get the app.
 */
export function AndroidAppSettings() {
    // Read after mount: the install id lives in this browser's storage only.
    const [deviceId, setDeviceId] = useState<string | null>(null);
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        /* eslint-disable react-hooks/set-state-in-effect -- browser storage is only readable after mount */
        setDeviceId(linkedAppDeviceId());
        setMounted(true);
        /* eslint-enable react-hooks/set-state-in-effect */
    }, []);

    if (!mounted) return null;
    return deviceId ? <ThisPhoneRinging deviceId={deviceId} /> : <GetTheApp />;
}

function ThisPhoneRinging({ deviceId }: { deviceId: string }) {
    const { t } = useLanguage();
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

    // Not linked to this person (signed in elsewhere since): nothing to switch.
    if (on === null) return null;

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

    return (
        <section className="mt-2 rounded-lg border border-[var(--card-border)] p-3">
            <div className="flex items-center justify-between gap-3">
                <label htmlFor="android-app-ring" className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Smartphone className="w-4 h-4 text-muted-foreground" />
                    {t("androidApp.ring.title", "Ring for new orders on this phone")}
                </label>
                <Switch id="android-app-ring" checked={on} disabled={busy} onCheckedChange={(v) => void flip(v)} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
                {t("androidApp.ring.desc", "Everyone in the team rings. This turns it off for you only.")}
            </p>
            <button
                type="button"
                onClick={() => void testRing()}
                disabled={testing || !on}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                {t("androidApp.ring.test", "Test ring")}
            </button>
        </section>
    );
}

function GetTheApp() {
    const { t } = useLanguage();
    const [qr, setQr] = useState<string | null>(null);
    const url = `${window.location.origin}${ANDROID_INSTALL_PATH}`;

    useEffect(() => {
        let cancelled = false;
        QRCode.toDataURL(url, { margin: 1, width: 240 }).then(
            (data) => {
                if (!cancelled) setQr(data);
            },
            (err: unknown) => reportOrderError(err, { operation: "android-app-qr" }),
        );
        return () => {
            cancelled = true;
        };
    }, [url]);

    return (
        <section className="mt-2 flex items-center gap-4 rounded-lg border border-[var(--card-border)] p-3">
            {qr && (
                <Image
                    src={qr}
                    alt={t("androidApp.card.qrLabel", "Code that opens the Fermi app download")}
                    width={96}
                    height={96}
                    unoptimized
                    className="h-24 w-24 shrink-0 rounded-md bg-white p-1"
                />
            )}
            <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Smartphone className="w-4 h-4 text-muted-foreground" />
                    {t("androidApp.card.title", "Fermi app for Android")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                    {t("androidApp.card.body", "Every new order rings on your phone with its own sound, and its card follows the order to delivery.")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                    {t("androidApp.card.scan", "Scan with your phone's camera")}
                    {" · "}
                    <a href={ANDROID_INSTALL_PATH} className="font-medium text-foreground underline underline-offset-2">
                        {t("androidApp.card.openLink", "Open the download page")}
                    </a>
                </p>
            </div>
        </section>
    );
}
