"use client";

import { useEffect, useState } from "react";
import { Button } from "@scheniders/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@scheniders/ui/dialog";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import type { AppDeviceLink as DeviceLink } from "@/lib/android-app";
import {
    captureAppLaunchFragment,
    forgetPendingAppLink,
    readPendingAppLink,
    registerAppDevice,
} from "@/lib/android-app-client";
import { reportOrderError } from "@/lib/order-telemetry";

const reportLinkFailure = (err: unknown) => reportOrderError(err, { operation: "android-app-link" });

/**
 * Links the Fermi Android app to whoever is signed in, so new orders ring this
 * phone. Does nothing in a browser. Render once, in the root layout.
 *
 * The app's launch hash is captured on the first render, before any redirect
 * to /login can drop it. Linking runs once someone is signed in, and again when
 * they switch store, so the phone rings for the store they are working in.
 *
 * A link the app did not open itself, naming a phone that isn't this person's
 * yet, could come from anyone: it asks first.
 */
export function AppDeviceLink() {
    const { user, tenantId } = useAuth();
    const { t } = useLanguage();
    const [asking, setAsking] = useState<DeviceLink | null>(null);
    const [busy, setBusy] = useState(false);
    // Captured during the first client render on purpose: a later effect could
    // run after the sign-in redirect replaced the address.
    useState(() => {
        captureAppLaunchFragment();
        return null;
    });

    useEffect(() => {
        if (!user?.id || !tenantId) return;
        const pending = readPendingAppLink();
        if (!pending) return;
        let cancelled = false;
        void (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (cancelled || !session) return;
            const outcome = await registerAppDevice(pending.link, pending.fromApp, session.access_token);
            if (cancelled || outcome !== "ask") return;
            // The app runs on Android only: on a computer the link is not ours.
            if (/Android/i.test(window.navigator.userAgent)) setAsking(pending.link);
            else forgetPendingAppLink();
        })().catch(reportLinkFailure);
        return () => {
            cancelled = true;
        };
    }, [user?.id, tenantId]);

    const refuse = () => {
        forgetPendingAppLink();
        setAsking(null);
    };

    const accept = async (link: DeviceLink) => {
        setBusy(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error("no session");
            await registerAppDevice(link, true, session.access_token);
            setAsking(null);
        } catch (err) {
            reportLinkFailure(err);
            toast.error(t("androidApp.link.failed"));
        } finally {
            setBusy(false);
        }
    };

    if (!asking) return null;
    return (
        <Dialog open onOpenChange={(open) => { if (!open && !busy) refuse(); }}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{t("androidApp.link.title")}</DialogTitle>
                    <DialogDescription>{t("androidApp.link.body")}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" disabled={busy} onClick={refuse}>
                        {t("androidApp.link.no")}
                    </Button>
                    <Button disabled={busy} onClick={() => void accept(asking)}>
                        {t("androidApp.link.yes")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
