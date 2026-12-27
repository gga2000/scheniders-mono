"use client";

import { useEffect, useState } from "react";
import { Fingerprint, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { proveWithPasskey } from "@/lib/passkey-client";
import { loadStepUpMethods, proveWithPassword, sendStepUpEmailLink, type StepUpMethods } from "@/lib/step-up-client";

/** What the owner is about to do, said at the top. */
export type StepUpPurpose = "passkey" | "password" | "google" | "admin" | "primePassword" | "passkeyRemove" | "adminRevoke" | "memberGoogleLink" | "accessApprove" | "email";

const WHY: Record<StepUpPurpose, string> = {
    passkey: "stepup.why.passkey",
    password: "stepup.why.password",
    google: "stepup.why.google",
    admin: "stepup.why.admin",
    primePassword: "stepup.why.primePassword",
    passkeyRemove: "stepup.why.passkeyRemove",
    adminRevoke: "stepup.why.adminRevoke",
    memberGoogleLink: "stepup.why.memberGoogleLink",
    accessApprove: "stepup.why.accessApprove",
    email: "stepup.why.email",
};

const PRIMARY =
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50";
const SECONDARY =
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-(--card-border) bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-(--pastel-mint) hover:text-teal-800 disabled:opacity-50";

/**
 * "Confirm it's you" before adding a passkey, setting a new password,
 * linking Google, making someone a shop admin or showing the saved Prime
 * password from a normal session, removing a passkey or taking an admin
 * out of a shop (lib/auth/step-up.ts). The account
 * proves itself with what it has: its current password, else one of its
 * passkeys, else a password reset by email (which opens the new-password
 * page, signs the other devices out and takes the passkeys off, so the
 * dialog says so before sending it). Not by email when the address itself is
 * what is being fixed: it is nobody's, or a stranger's. Hands the step-up
 * token to `onProven`; the server checks it again when the change is made.
 */
export function StepUpDialog({
    purpose,
    onProven,
    onClose,
}: {
    purpose: StepUpPurpose;
    onProven: (token: string) => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [methods, setMethods] = useState<StepUpMethods | "failed" | null>(null);
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [linkSentTo, setLinkSentTo] = useState<string | null>(null);

    useEffect(() => {
        loadStepUpMethods().then(setMethods, () => setMethods("failed"));
    }, []);
    const retry = () => {
        setMethods(null);
        loadStepUpMethods().then(setMethods, () => setMethods("failed"));
    };

    const submitPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        const proof = await proveWithPassword(password);
        setBusy(false);
        if (proof.ok) {
            onProven(proof.token);
            return;
        }
        setError(t(proof.reason === "wrong" ? "stepup.wrong" : proof.reason === "too_many" ? "stepup.tooMany" : "stepup.failed"));
    };

    const confirmWithPasskey = async () => {
        setError(null);
        setBusy(true);
        const proof = await proveWithPasskey();
        setBusy(false);
        if (proof.ok) {
            onProven(proof.token);
            return;
        }
        if (proof.reason !== "cancelled") setError(t(proof.reason === "too_many" ? "stepup.tooMany" : "stepup.failed"));
    };

    const sendLink = async (email: string) => {
        setError(null);
        setBusy(true);
        const sent = await sendStepUpEmailLink();
        setBusy(false);
        if (sent.ok) setLinkSentTo(email);
        else setError(t(sent.reason === "too_many" ? "stepup.tooMany" : "stepup.failed"));
    };

    const known = methods !== null && methods !== "failed" ? methods : null;
    const mailbox = purpose === "email" ? null : (known?.email ?? null);
    const noProof = known !== null && !known.password && !known.passkey;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-md">
                <div className="flex flex-col gap-5" data-testid="step-up-dialog">
                    <DialogHeader className="mb-0">
                        <DialogTitle className="flex items-center gap-2 text-left">
                            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden />
                            <span dir={dir}>{t("stepup.title")}</span>
                        </DialogTitle>
                        <DialogDescription className="text-left" dir={dir}>
                            {t(WHY[purpose])}
                        </DialogDescription>
                    </DialogHeader>

                    {methods === null && (
                        <div className="flex justify-center py-4" role="status" aria-label={t("stepup.checking")}>
                            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden />
                        </div>
                    )}

                    {methods === "failed" && (
                        <div className="flex flex-col gap-3">
                            <p role="alert" dir={dir} className="text-left text-sm text-red-700">{t("stepup.failed")}</p>
                            <button type="button" onClick={retry} className={SECONDARY}>{t("stepup.retry")}</button>
                        </div>
                    )}

                    {known?.password && (
                        <form onSubmit={submitPassword} className="flex flex-col gap-3">
                            <label className="block">
                                <span dir={dir} className="mb-2 block text-left text-[13px] font-medium text-foreground">{t("stepup.password")}</span>
                                <span className="relative block">
                                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        autoComplete="current-password"
                                        autoFocus
                                        required
                                        data-testid="step-up-password"
                                        className="h-11 w-full rounded-xl border border-(--card-border) bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:border-foreground"
                                    />
                                </span>
                            </label>
                            <button type="submit" disabled={busy || password.length === 0} className={PRIMARY}>
                                {busy ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                                        {t("stepup.checking")}
                                    </>
                                ) : (
                                    t("stepup.confirm")
                                )}
                            </button>
                        </form>
                    )}

                    {known?.passkey && (
                        <div className="flex flex-col gap-2">
                            {!known.password && <p dir={dir} className="text-left text-sm text-muted-foreground">{t("stepup.passkeyOnly")}</p>}
                            <button type="button" onClick={confirmWithPasskey} disabled={busy} className={known.password ? SECONDARY : PRIMARY}>
                                <Fingerprint className="h-4 w-4" aria-hidden />
                                {t("stepup.usePasskey")}
                            </button>
                        </div>
                    )}

                    {noProof && <p dir={dir} className="text-left text-sm text-muted-foreground">{t("stepup.noProof")}</p>}

                    {error && (
                        <p role="alert" dir={dir} className="text-left text-sm text-red-700" data-testid="step-up-error">
                            {error}
                        </p>
                    )}

                    {mailbox &&
                        (linkSentTo ? (
                            <p role="status" dir={dir} className="flex items-start gap-2 text-left text-sm text-foreground">
                                <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                                {t("stepup.linkSent", { email: linkSentTo })}
                            </p>
                        ) : noProof ? (
                            <button type="button" onClick={() => sendLink(mailbox)} disabled={busy} className={PRIMARY}>
                                <Mail className="h-4 w-4" aria-hidden />
                                <bdi>{busy ? t("stepup.sending") : t("stepup.sendLink", { email: mailbox })}</bdi>
                            </button>
                        ) : (
                            <div className="flex flex-col gap-1">
                                <button
                                    type="button"
                                    onClick={() => sendLink(mailbox)}
                                    disabled={busy}
                                    dir={dir}
                                    className="text-left text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-50"
                                >
                                    {t("stepup.forgot")}
                                </button>
                                <p dir={dir} className="text-left text-xs text-muted-foreground" data-testid="step-up-reset-note">
                                    {t("stepup.resetNote")}
                                </p>
                            </div>
                        ))}

                    <button type="button" onClick={onClose} className="self-start text-sm font-medium text-muted-foreground hover:text-foreground">
                        {t("stepup.later")}
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
