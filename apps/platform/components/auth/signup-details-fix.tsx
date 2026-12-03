"use client";

// =====================================================================
// Fixing a mistyped email or phone after sign-up
// =====================================================================
// The "check your email" step shows what the owner typed, each with an
// Edit button (useSignupFix does the saving; the form's "back to the form"
// uses the same hook). A new email gets a new confirm link, and the one
// mailed to the mistyped address stops working (lib/signup-fix.ts).
// =====================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Pencil } from "lucide-react";
import { z } from "zod";
import { formatIraqiPhoneDisplay, isValidIraqiMobile, normalizeIraqiMobile } from "@scheniders/shared";
import type { useAuthCaptcha } from "@/components/auth/auth-captcha";
import { SignupPhoneCheck } from "@/components/auth/signup-phone-check";
import type { useLanguage } from "@/hooks/use-language";
import { latinDigitsValue } from "@/lib/latin-digits-input";

type Translate = ReturnType<typeof useLanguage>["t"];
type Captcha = ReturnType<typeof useAuthCaptcha>;

/** What the new account holds now: its email and the owner's mobile (07XXXXXXXXX). */
export type SignupDetails = { email: string; phone: string | null };
/** The sign-up page's ticket for the account it just made (lib/signup-wait.ts). */
export type SignupTicket = { userId: string; ticket: string };
export type SignupFixField = "email" | "phone";
/** What to change; a field left out stays as it is. */
export type SignupFixChange = { email?: string; phone?: string; phoneProof?: string | null };
export type SignupFixOutcome =
    | { ok: true; details: SignupDetails }
    | { ok: false; field: SignupFixField | null; messageKey: string; details?: SignupDetails };

/** Something, an @, a dot and something: the server checks the rest. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fixedSchema = z.object({
    success: z.literal(true),
    data: z.object({ email: z.string().nullable(), contact_phone: z.string().nullable() }),
});
const refusalSchema = z.object({
    code: z.string(),
    field: z.string().nullable().optional(),
    retry_after: z.number().optional(),
    email: z.string().nullable().optional(),
});

/** How many times the page waits out the auth server's pause between two mails before it gives up. */
const WAIT_ROUNDS = 3;

/** What a refusal tells the owner, and the field it belongs to. */
function refusalOutcome(code: string, field: string | null | undefined): { field: SignupFixField | null; messageKey: string } {
    switch (code) {
        case "invalid":
            if (field === "email") return { field: "email", messageKey: "signup.err.emailInvalid" };
            if (field === "contact_phone") return { field: "phone", messageKey: "signup.err.phoneInvalid" };
            return { field: null, messageKey: "signup.fix.failed" };
        case "email_taken":
            return { field: "email", messageKey: "signup.err.emailTaken" };
        case "phone_unverified":
            return { field: "phone", messageKey: "signup.fix.phoneUnverified" };
        case "confirmed":
            return { field: null, messageKey: "signup.fix.confirmed" };
        case "unknown":
        case "expired":
            return { field: null, messageKey: "signup.fix.expired" };
        case "captcha_failed":
            return { field: null, messageKey: "signup.captchaRejected" };
        case "captcha_unavailable":
            return { field: null, messageKey: "signup.err.captchaUnavailable" };
        case "too_many":
            return { field: null, messageKey: "signup.err.tooMany" };
        default:
            return { field: null, messageKey: "signup.fix.failed" };
    }
}

/** The first thing wrong with a change before it is sent, if anything. */
export function signupFixMistake(change: SignupFixChange): { field: SignupFixField; messageKey: string } | null {
    if (change.email !== undefined) {
        const email = change.email.trim();
        if (email.length === 0) return { field: "email", messageKey: "signup.err.emailMissing" };
        if (!EMAIL_SHAPE.test(email)) return { field: "email", messageKey: "signup.err.emailInvalid" };
    }
    if (change.phone !== undefined && !isValidIraqiMobile(change.phone)) return { field: "phone", messageKey: "signup.err.phoneInvalid" };
    return null;
}

/**
 * Saves a fix for the account the page just made. The auth server leaves a
 * pause between two confirm mails to one account (a minute, most often just
 * after sign-up); the hook waits it out, counting down in `waitLeft`, and
 * sends again by itself.
 */
export function useSignupFix({
    ticket,
    captcha,
    details,
}: {
    /** Null before sign-up, or when the page was not given one: nothing can be fixed from here. */
    ticket: SignupTicket | null;
    captcha: Captcha;
    details: SignupDetails | null;
}) {
    const [saving, setSaving] = useState(false);
    const [waitLeft, setWaitLeft] = useState(0);
    const live = useRef(true);
    useEffect(() => {
        live.current = true;
        return () => {
            live.current = false;
        };
    }, []);

    const countDown = useCallback(
        (seconds: number) =>
            new Promise<void>((done) => {
                let left = seconds;
                setWaitLeft(left);
                const tick = () => {
                    left -= 1;
                    if (!live.current) return done();
                    setWaitLeft(Math.max(0, left));
                    if (left <= 0) return done();
                    window.setTimeout(tick, 1000);
                };
                window.setTimeout(tick, 1000);
            }),
        [],
    );

    const post = useCallback(
        async (change: SignupFixChange): Promise<SignupFixOutcome | { wait: number }> => {
            if (!ticket || !details) return { ok: false, field: null, messageKey: "signup.fix.expired" };
            // Each answer spends a CAPTCHA token, whatever it is.
            const captchaToken = await captcha.fresh();
            if (captcha.enabled && !captchaToken) return { ok: false, field: null, messageKey: "signup.captchaRejected" };
            let res: Response;
            try {
                res = await fetch("/api/auth/signup/fix", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        user_id: ticket.userId,
                        ticket: ticket.ticket,
                        email: change.email?.trim(),
                        contact_phone: change.phone,
                        phone_proof: change.phoneProof ?? undefined,
                        captcha_token: captchaToken,
                    }),
                });
            } catch {
                return { ok: false, field: null, messageKey: "signup.err.network" };
            } finally {
                captcha.reset();
            }
            const body: unknown = await res.json().catch(() => null);
            const fixed = fixedSchema.safeParse(body);
            if (res.ok && fixed.success) {
                return { ok: true, details: { email: fixed.data.data.email ?? details.email, phone: fixed.data.data.contact_phone } };
            }
            const refusal = refusalSchema.safeParse(body);
            if (!refusal.success) return { ok: false, field: null, messageKey: "signup.fix.failed" };
            if (refusal.data.code === "wait") return { wait: refusal.data.retry_after ?? 60 };
            const outcome = refusalOutcome(refusal.data.code, refusal.data.field);
            // The email may already have moved when the phone is what was refused.
            const email = refusal.data.email;
            return { ok: false, ...outcome, details: typeof email === "string" ? { ...details, email } : undefined };
        },
        [captcha, ticket, details],
    );

    const save = useCallback(
        async (change: SignupFixChange): Promise<SignupFixOutcome> => {
            const mistake = signupFixMistake(change);
            if (mistake) return { ok: false, ...mistake };
            setSaving(true);
            try {
                for (let round = 0; round <= WAIT_ROUNDS; round++) {
                    const answer = await post(change);
                    if (!("wait" in answer)) return answer;
                    if (round === WAIT_ROUNDS) break;
                    await countDown(answer.wait);
                    if (!live.current) break;
                }
                return { ok: false, field: null, messageKey: "signup.fix.failed" };
            } finally {
                if (live.current) {
                    setSaving(false);
                    setWaitLeft(0);
                }
            }
        },
        [post, countDown],
    );

    return { save, saving, waitLeft };
}

/** The label on a save button: saving, or counting down to the mail. */
export function signupFixSavingLabel(t: Translate, waitLeft: number): string {
    return waitLeft > 0 ? t("signup.fix.waiting", { count: waitLeft }) : t("signup.fix.saving");
}

const INPUT =
    "w-full h-[48px] px-3.5 rounded-xl bg-white border text-[15px] text-[#1E1E1E] placeholder:text-[#C2BCB0] focus:outline-none focus:ring-4 focus:ring-[#E5243B]/50 transition";

/**
 * The box under "check your email": the email and the phone the owner
 * typed, each with Edit. Saving the email sends a new link to it.
 */
export function SignupDetailsFix({
    ticket,
    details,
    onFixed,
    captcha,
    phoneCodeOn,
    t,
    dir,
}: {
    ticket: SignupTicket;
    details: SignupDetails;
    onFixed: (details: SignupDetails, field: SignupFixField) => void;
    captcha: Captcha;
    /** While the console's switch is on, a new number is proven with a WhatsApp code first (B11). */
    phoneCodeOn: boolean;
    t: Translate;
    dir: "rtl" | "ltr";
}) {
    const { save, saving, waitLeft } = useSignupFix({ ticket, captcha, details });
    const [editing, setEditing] = useState<SignupFixField | null>(null);
    const [draft, setDraft] = useState("");
    const [phoneProof, setPhoneProof] = useState<string | null>(null);
    const [error, setError] = useState<{ field: SignupFixField | null; message: string } | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (editing) inputRef.current?.focus();
    }, [editing]);

    const open = (field: SignupFixField) => {
        setError(null);
        setPhoneProof(null);
        setDraft(field === "email" ? details.email : (details.phone ?? ""));
        setEditing(field);
    };
    const close = () => {
        setEditing(null);
        setError(null);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing || saving) return;
        setError(null);
        const field = editing;
        const unchanged =
            field === "email" ? draft.trim().toLowerCase() === details.email.toLowerCase() : normalizeIraqiMobile(draft) === details.phone;
        if (unchanged) {
            close();
            return;
        }
        if (field === "phone" && phoneCodeOn && phoneProof === null) {
            setError({ field: "phone", message: t("signup.fix.phoneUnverified") });
            return;
        }
        const outcome = await save(field === "email" ? { email: draft } : { phone: draft, phoneProof });
        if (outcome.ok) {
            setEditing(null);
            onFixed(outcome.details, field);
            return;
        }
        setError({ field: outcome.field, message: t(outcome.messageKey) });
    };

    const row = (field: SignupFixField, label: string, value: string | null) => (
        <div className="flex items-center gap-3 px-4 py-3">
            <span dir={dir} className="w-16 shrink-0 text-left text-xs text-[#8A847A]">
                {label}
            </span>
            <span dir="ltr" className="min-w-0 flex-1 break-all text-left text-[14px] font-medium tabular-nums text-[#1E1E1E]" data-testid={`signup-fix-${field}-value`}>
                {value ?? <span dir={dir} className="font-normal text-[#A8A196]">{t("signup.fix.noPhone")}</span>}
            </span>
            <button
                type="button"
                onClick={() => open(field)}
                disabled={editing !== null}
                data-testid={`signup-fix-${field}-edit`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E2DCCF] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#1E1E1E] hover:border-[#1E1E1E] disabled:opacity-40 disabled:hover:border-[#E2DCCF] transition-colors"
            >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                {t("signup.fix.edit")}
            </button>
        </div>
    );

    const editor = (field: SignupFixField) => {
        const fieldError = error && (error.field === field || error.field === null) ? error.message : null;
        const usePhoneCode = field === "phone" && phoneCodeOn;
        return (
            <form onSubmit={submit} noValidate className="px-4 py-3.5 bg-[#FFFBF6]" data-testid={`signup-fix-${field}-form`}>
                {usePhoneCode ? (
                    <SignupPhoneCheck phone={draft} onPhoneChange={setDraft} proof={phoneProof} onProof={setPhoneProof} captcha={captcha} t={t} dir={dir} />
                ) : (
                    <>
                        <label htmlFor={`signup-fix-${field}`} dir={dir} className="mb-1.5 block text-left text-xs text-[#8A847A]">
                            {field === "email" ? t("signup.fix.email") : t("signup.fix.phone")}
                        </label>
                        <input
                            ref={inputRef}
                            id={`signup-fix-${field}`}
                            type={field === "email" ? "email" : "tel"}
                            dir="ltr"
                            inputMode={field === "email" ? "email" : "tel"}
                            autoComplete={field === "email" ? "email" : "tel"}
                            value={draft}
                            onChange={(e) => {
                                setError(null);
                                setDraft(field === "email" ? e.target.value : latinDigitsValue(e));
                            }}
                            placeholder={field === "email" ? "you@example.com" : "07XXXXXXXXX"}
                            disabled={saving}
                            aria-invalid={fieldError ? true : undefined}
                            className={`${INPUT} ${fieldError ? "border-[#E5243B]" : "border-[#1E1E1E]"}`}
                        />
                    </>
                )}
                {fieldError && (
                    <p role="alert" className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-[#C81E33]" data-testid="signup-fix-error">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span dir={dir} className="text-left">{fieldError}</span>
                    </p>
                )}
                <div className="mt-3 flex gap-2">
                    <button
                        type="button"
                        onClick={close}
                        disabled={saving}
                        className="h-[42px] rounded-xl border border-[#E2DCCF] bg-white px-4 text-[13px] font-semibold text-[#1E1E1E] hover:border-[#1E1E1E] disabled:opacity-40 transition-colors"
                    >
                        {t("signup.fix.cancel")}
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        data-testid={`signup-fix-${field}-save`}
                        className="flex h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] px-4 text-[13px] font-semibold text-white hover:bg-black disabled:opacity-60 transition-colors"
                    >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                        <span dir={dir}>
                            {saving ? signupFixSavingLabel(t, waitLeft) : field === "email" ? t("signup.fix.saveEmail") : t("signup.fix.savePhone")}
                        </span>
                    </button>
                </div>
                <p dir={dir} className="mt-2 text-left text-xs text-[#8A847A]">
                    {field === "email" ? t("signup.fix.emailNote") : t("signup.fix.phoneNote")}
                </p>
            </form>
        );
    };

    return (
        <div className="overflow-hidden rounded-2xl border border-[#E2DCCF] bg-white" data-testid="signup-fix">
            <p dir={dir} className="border-b border-[#F0EBE1] px-4 py-2.5 text-left text-[13px] font-bold text-[#1E1E1E]">
                {t("signup.fix.title")}
            </p>
            <div className="divide-y divide-[#F0EBE1]">
                {editing === "email" ? editor("email") : row("email", t("signup.fix.email"), details.email)}
                {editing === "phone"
                    ? editor("phone")
                    : row("phone", t("signup.fix.phone"), details.phone ? formatIraqiPhoneDisplay(details.phone) : null)}
            </div>
            {error && error.field === null && editing === null && (
                <p role="alert" className="flex items-start gap-1.5 border-t border-[#F0EBE1] px-4 py-2.5 text-[13px] font-medium text-[#C81E33]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span dir={dir} className="text-left">{error.message}</span>
                </p>
            )}
        </div>
    );
}
