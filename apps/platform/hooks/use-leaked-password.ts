"use client";

import { useEffect, useState } from "react";
import { passwordIsLeaked } from "@/lib/leaked-password";
import { PASSWORD_MIN_LENGTH } from "@/lib/password-policy";

/** How long typing must pause before the list is asked. */
export const LEAK_CHECK_PAUSE_MS = 600;

/**
 * True once the leaked-password list (lib/leaked-password.ts) has answered
 * that the password as it stands is on it: it is then called weak, like the
 * meter's two lowest levels. False while typing, while asking, for a password
 * too short to be accepted anyway, and when the list cannot be reached.
 */
export function useLeakedPassword(password: string): boolean {
    const [leakedPassword, setLeakedPassword] = useState<string | null>(null);

    useEffect(() => {
        if (password.length < PASSWORD_MIN_LENGTH) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            void passwordIsLeaked(password, controller.signal).then((leaked) => {
                if (!controller.signal.aborted && leaked === true) setLeakedPassword(password);
            });
        }, LEAK_CHECK_PAUSE_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [password]);

    return leakedPassword !== null && leakedPassword === password;
}
