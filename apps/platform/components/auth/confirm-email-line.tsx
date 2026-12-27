"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronRight, CircleCheck, Mail } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { EMAIL_CONFIRMED_PARAM, isEmailUnproven } from "@/lib/email-unproven";
import { cn } from "@/lib/utils";
import { useConfirmEmailStore } from "@/store/use-confirm-email-store";

/** How long the good news stays. */
const DONE_MS = 8_000;

/** Whether this page was opened by a pressed confirm link; read once, since the address is cleaned right after. */
let cameFromLink: boolean | null = null;
function readCameFromLink(): boolean {
    cameFromLink ??= new URLSearchParams(window.location.search).get(EMAIL_CONFIRMED_PARAM) === "confirmed";
    return cameFromLink;
}
const neverChanges = () => () => {};

/**
 * What ConfirmEmailStrip shows. «أكّد إيميلك بأي وقت»: a small line at the top while nobody has confirmed the
 * owner's email. It opens the window that sends the link again or fixes the
 * address. Once the link is pressed, on this device or another, it turns
 * green for a moment and goes.
 */
export function ConfirmEmailLine({ className }: { className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { user } = useAuth();
    const show = useConfirmEmailStore((s) => s.show);
    const waiting = isEmailUnproven(user);
    /** The account that was still waiting while this page was open. */
    const [waitedHere, setWaitedHere] = useState<string | null>(null);
    if (user && waiting && waitedHere !== user.id) setWaitedHere(user.id);
    const [seen, setSeen] = useState(false);
    const openedByLink = useSyncExternalStore(neverChanges, readCameFromLink, () => false);
    const justConfirmed = user !== null && !waiting && !seen && (waitedHere === user.id || openedByLink);

    useEffect(() => {
        if (!openedByLink) return;
        const url = new URL(window.location.href);
        if (!url.searchParams.has(EMAIL_CONFIRMED_PARAM)) return;
        url.searchParams.delete(EMAIL_CONFIRMED_PARAM);
        window.history.replaceState(null, "", url);
    }, [openedByLink]);

    useEffect(() => {
        if (!justConfirmed) return;
        const timer = setTimeout(() => {
            cameFromLink = false;
            setSeen(true);
        }, DONE_MS);
        return () => clearTimeout(timer);
    }, [justConfirmed]);

    const look = "flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[15px] font-semibold text-[#1d1715]";
    if (waiting) {
        return (
            <div className={className}>
                <button
                    type="button"
                    data-testid="confirm-email-strip"
                    onClick={() => show()}
                    className={cn(look, "bg-[#fbeccf] transition-colors hover:bg-[#f7e2b8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1715]")}
                >
                    <Mail className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span dir={dir} className="min-w-0 flex-1 text-left">{t("confirmEmail.strip")}</span>
                    <ChevronRight className="h-5 w-5 shrink-0 opacity-60" aria-hidden="true" />
                </button>
            </div>
        );
    }
    if (justConfirmed) {
        return (
            <div className={className}>
                <p role="status" data-testid="email-confirmed-line" className={cn(look, "bg-[#c7f0d8]")}>
                    <CircleCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span dir={dir} className="min-w-0 flex-1 text-left">{t("confirmEmail.done")}</span>
                </p>
            </div>
        );
    }
    return null;
}
