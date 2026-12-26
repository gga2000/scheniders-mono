import { useEffect } from "react";
import { takeEmailProof } from "@/lib/confirm-mail-client";
import { diag } from "@/lib/diag";

const FIRST_WAIT_MS = 5_000;
const LONGEST_WAIT_MS = 60_000;

/**
 * While `on`, notices that the email was confirmed on another device, most
 * often the phone the mail was opened on. Asks as soon as this page is looked
 * at again; while it stays open every few seconds at first and then every
 * minute, and starts over when `soon` changes (the window that asks for the
 * link has opened: the answer is near).
 */
export function useEmailProofWatch(on: boolean, soon: boolean): void {
    useEffect(() => {
        if (!on) return;
        let wait = FIRST_WAIT_MS;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let asking = false;
        let stopped = false;
        const ask = async () => {
            if (asking || document.visibilityState !== "visible") return;
            asking = true;
            try {
                await takeEmailProof();
            } catch (cause) {
                diag.warn("[Auth] Email proof not asked, trying later:", cause);
            } finally {
                asking = false;
            }
        };
        const askLater = () => {
            timer = setTimeout(async () => {
                await ask();
                wait = Math.min(wait * 1.5, LONGEST_WAIT_MS);
                if (!stopped) askLater();
            }, wait);
        };
        askLater();
        const onBack = () => void ask();
        document.addEventListener("visibilitychange", onBack);
        window.addEventListener("focus", onBack);
        return () => {
            stopped = true;
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", onBack);
            window.removeEventListener("focus", onBack);
        };
    }, [on, soon]);
}
