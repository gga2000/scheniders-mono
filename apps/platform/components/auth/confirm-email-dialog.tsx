"use client";

import { useState } from "react";
import { Mail, MailCheck, X } from "lucide-react";
import { z } from "zod";
import { Dialog, DialogClose, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { ConfirmEmailFix } from "@/components/auth/confirm-email-fix";
import { ConfirmEmailLink } from "@/components/auth/confirm-email-link";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useSecondsUntil } from "@/hooks/use-seconds-until";
import { askForConfirmMail, takeEmailProof, type ConfirmMail } from "@/lib/confirm-mail-client";
import { isEmailUnproven } from "@/lib/email-unproven";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useConfirmEmailStore } from "@/store/use-confirm-email-store";

/** The auth server sends one mail a minute to an address. */
const MAIL_PAUSE_MS = 60_000;

const PROBLEMS = {
    missing: "signup.err.emailMissing",
    invalid: "signup.err.emailInvalid",
    email_taken: "confirmEmail.taken",
    too_many: "signup.err.tooMany",
    failed: "confirmEmail.failed",
} as const;

/**
 * "Confirm your email", for an owner who is already in the shop: where the
 * link went, sending it again, and moving the account to the right address
 * when this one has a typo. The window notices by itself that the link was
 * pressed, on any device, and says what is open now.
 */
export function ConfirmEmailDialog() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { user, refreshProfile } = useAuth();
    const reason = useConfirmEmailStore((s) => s.reason);
    const hide = useConfirmEmailStore((s) => s.hide);
    const waiting = isEmailUnproven(user);
    const email = user?.email ?? "";
    const [fixing, setFixing] = useState(false);
    /** The right address as typed, kept while "Confirm it's you" stands in for this window. */
    const [typed, setTyped] = useState("");
    const [provingMe, setProvingMe] = useState(false);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<{ key: string; email: string } | null>(null);
    const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
    const [mailAgainAt, setMailAgainAt] = useState(0);
    const mailAgainIn = useSecondsUntil(mailAgainAt);

    const ask = async (fix?: { email: string; stepUpToken?: string }): Promise<Extract<ConfirmMail, { ok: true }> | null> => {
        setProblem(null);
        setDone(null);
        setBusy(true);
        const answer = await askForConfirmMail(fix);
        setBusy(false);
        if (answer.ok) {
            setMailAgainAt(Date.now() + MAIL_PAUSE_MS);
            return answer;
        }
        // Another address has no pause of its own: there it is the mail budget of the hour.
        if (answer.reason === "wait" && fix) setProblem("too_many");
        else if (answer.reason === "wait") setMailAgainAt(Date.now() + answer.seconds * 1000);
        else if (answer.reason === "step_up") setProvingMe(true);
        else if (answer.reason === "confirmed") await takeEmailProof();
        else setProblem(answer.reason);
        return null;
    };

    const sendAgain = async () => {
        const sent = await ask();
        if (sent) setDone({ key: "signup.confirmResent", email: sent.email });
    };

    const moveToTyped = async (stepUpToken?: string) => {
        const right = typed.trim().toLowerCase();
        if (right === email.toLowerCase()) return setFixing(false);
        if (!z.email().safeParse(right).success) return setProblem(right === "" ? "missing" : "invalid");
        const moved = await ask({ email: right, stepUpToken });
        if (!moved) return;
        // The session and the profile still carry the old address, which the page behind this one shows.
        setBusy(true);
        await supabase.auth.refreshSession();
        await refreshProfile();
        setBusy(false);
        setFixing(false);
        setDone({ key: "confirmEmail.moved", email: moved.email });
    };

    if (provingMe) {
        return (
            <StepUpDialog
                purpose="email"
                onClose={() => setProvingMe(false)}
                onProven={(token) => {
                    setProvingMe(false);
                    void moveToTyped(token);
                }}
            />
        );
    }

    const Icon = waiting ? Mail : MailCheck;
    const line = waiting ? (reason ? t(`confirmEmail.why.${reason}`) : null) : t(reason ? `confirmEmail.done.${reason}` : "confirmEmail.done.body");
    return (
        <Dialog open onOpenChange={(open) => !open && hide()}>
            <DialogWindowContent
                data-testid="confirm-email-dialog"
                className={cn("left-1/2 top-1/2 max-h-[92dvh] w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] shadow-2xl", balooArabic.variable)}
            >
                <header className="relative shrink-0 bg-[#fbeccf] px-6 pb-5 pt-6 text-[#1d1715]">
                    <Icon className="h-9 w-9" strokeWidth={1.75} aria-hidden="true" />
                    <DialogTitle dir={dir} className={cn("mt-2 text-left text-[26px] font-bold leading-tight text-[#1d1715]", FERMI_DISPLAY)}>
                        {t(waiting ? "confirmEmail.title" : "confirmEmail.done")}
                    </DialogTitle>
                    <DialogDescription dir={dir} className={line ? "mt-1 text-left text-[15px] leading-relaxed text-[#1d1715]" : "sr-only"}>
                        {line ?? t("confirmEmail.how")}
                    </DialogDescription>
                    <div className="absolute right-3 top-3">
                        <DialogClose aria-label={t("common.close")} className="flex h-10 w-10 items-center justify-center rounded-full text-[#1d1715] transition-colors hover:bg-black/[0.06]">
                            <X className="h-5 w-5" aria-hidden="true" />
                        </DialogClose>
                    </div>
                </header>
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
                    {!waiting ? (
                        <button type="button" onClick={hide} className="h-12 w-full rounded-2xl bg-primary text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                            {t("confirmEmail.done.close")}
                        </button>
                    ) : fixing ? (
                        <ConfirmEmailFix
                            typed={typed}
                            onType={(next) => {
                                setProblem(null);
                                setTyped(next);
                            }}
                            busy={busy}
                            problem={problem === null ? null : t(PROBLEMS[problem])}
                            onSave={() => void moveToTyped()}
                            onBack={() => {
                                setProblem(null);
                                setFixing(false);
                            }}
                        />
                    ) : (
                        <ConfirmEmailLink
                            email={email}
                            mailed={!!user?.confirmation_sent_at}
                            busy={busy}
                            done={done === null ? null : t(done.key, { email: done.email })}
                            problem={problem === null ? null : t(PROBLEMS[problem])}
                            waitLeft={mailAgainIn}
                            onSend={() => void sendAgain()}
                            onFix={() => {
                                setProblem(null);
                                setTyped(email);
                                setFixing(true);
                            }}
                        />
                    )}
                </div>
            </DialogWindowContent>
        </Dialog>
    );
}
