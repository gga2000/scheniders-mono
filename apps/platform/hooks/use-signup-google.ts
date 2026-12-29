"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { diag } from "@/lib/diag";
import type { SignupHandover } from "@/lib/signup-handover";
import { keepAnswers } from "@/lib/signup-kept-answers";
import { SIGNUP_PAGE, SIGNUP_WITH_GOOGLE } from "@/lib/signup-paths";
import { supabase } from "@/lib/supabase";

/** What the server knew when it drew the sign-up page. */
export interface GoogleAtSignup {
    /** False in a browser where Google signs nobody in (lib/embedded-browser.ts). */
    offered: boolean;
    /** The address of the Google account this browser came back with. */
    email: string | null;
    /** They went to Google, and nobody was let in. */
    failed: boolean;
}

export interface SignupGoogle {
    /** The button is there: Google can be used, and no account of it is held yet. */
    offered: boolean;
    /** The Google account the shop will be made for; null while the form asks for an email and a password. */
    email: string | null;
    /** The page is about to give way to Google's. */
    leaving: boolean;
    /** Why the button has to be pressed again, as a word key. */
    problem: "signup.google.failed" | "signup.google.gone" | null;
    /** To Google and back, with the form's answers kept. */
    go: (answers: SignupHandover) => Promise<void>;
    /** The owner wants another email after all. */
    letGo: () => Promise<void>;
    /** The server found this browser signed out of the account. */
    lost: () => void;
}

/** The way in with Google on the sign-up page: there, back, and out of it again. */
export function useSignupGoogle(opened: GoogleAtSignup): SignupGoogle {
    const { signInWithGoogle } = useAuth();
    const [email, setEmail] = useState(opened.email);
    const [leaving, setLeaving] = useState(false);
    const [problem, setProblem] = useState<SignupGoogle["problem"]>(opened.failed ? "signup.google.failed" : null);
    /** One account was turned down here: Google would otherwise come straight back with it. */
    const [pickAccount, setPickAccount] = useState(false);

    // Back from Google with the browser's own button, the page can come back as it was left.
    useEffect(() => {
        const onShow = (event: PageTransitionEvent) => {
            if (event.persisted) setLeaving(false);
        };
        window.addEventListener("pageshow", onShow);
        return () => window.removeEventListener("pageshow", onShow);
    }, []);

    return {
        offered: opened.offered && email === null,
        email,
        leaving,
        problem,
        go: async (answers) => {
            setProblem(null);
            setLeaving(true);
            keepAnswers(answers);
            // The kept answers are the newest: on the way back, the ones in a link must not win over them.
            window.history.replaceState(null, "", SIGNUP_PAGE);
            const { error } = await signInWithGoogle(SIGNUP_WITH_GOOGLE, { pickAccount });
            if (!error) return;
            setProblem("signup.google.failed");
            setLeaving(false);
        },
        letGo: async () => {
            setEmail(null);
            setPickAccount(true);
            window.history.replaceState(null, "", SIGNUP_PAGE);
            const { error } = await supabase.auth.signOut({ scope: "local" });
            // Signing up with an email ends whatever session is left here (lib/auth/first-sign-in.ts).
            if (error) diag.warn("[Signup] Google account not signed out here:", error.message);
        },
        lost: () => {
            setEmail(null);
            setProblem("signup.google.gone");
            window.history.replaceState(null, "", SIGNUP_PAGE);
        },
    };
}
