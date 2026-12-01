"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import type { GoogleLinkStart } from "@/lib/link-google-client";
import { GOOGLE_LINK_FAILED_PARAM } from "@/lib/auth/google-link-return";

/**
 * When an employee lands on /settings?linkGoogle=1 (via the admin's Flow-A claim
 * link, which just signed them into their own account), automatically start the
 * Google link. That sign-in is a magic link, so the employee confirms it is them
 * first (their password or a passkey), as anyone linking Google does. linkGoogle
 * redirects back to /settings (no param), so it can't loop.
 *
 * A link the auth server refused comes back to /settings?google_link=failed
 * (app/api/auth/callback): say so once, and take the parameter off the
 * address so a reload does not say it again.
 */
export function AutoLinkGoogle() {
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const { linkGoogle, user, googleLinked } = useAuth();
    const { t } = useLanguage();
    const fired = useRef(false);
    const toldRefusal = useRef(false);
    const [askingProof, setAskingProof] = useState(false);

    useEffect(() => {
        if (toldRefusal.current || params.get(GOOGLE_LINK_FAILED_PARAM) !== "failed") return;
        toldRefusal.current = true;
        toast.error(t("settings.signin.linkRefused"));
        const rest = new URLSearchParams(params.toString());
        rest.delete(GOOGLE_LINK_FAILED_PARAM);
        const query = rest.toString();
        router.replace(query ? `${pathname}?${query}` : pathname);
    }, [params, pathname, router, t]);

    /** Off to Google, or the dialog first, or say it failed. */
    const settle = useCallback(
        (started: GoogleLinkStart) => {
            if (started.outcome === "step_up") setAskingProof(true);
            else if (started.outcome === "failed") toast.error(t("settings.signin.linkFailed"), started.message ?? undefined);
        },
        [t],
    );

    useEffect(() => {
        if (fired.current) return;
        if (params.get("linkGoogle") === "1" && user && !googleLinked) {
            fired.current = true;
            void linkGoogle().then(settle);
        }
    }, [params, user, googleLinked, linkGoogle, settle]);

    if (!askingProof) return null;
    return (
        <StepUpDialog
            purpose="google"
            onClose={() => setAskingProof(false)}
            onProven={(token) => {
                setAskingProof(false);
                void linkGoogle(token).then(settle);
            }}
        />
    );
}
