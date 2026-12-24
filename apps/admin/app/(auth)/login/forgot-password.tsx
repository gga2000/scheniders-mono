"use client";

import { useRef, useState } from "react";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { TurnstileBox, type TurnstileHandle } from "@scheniders/ui/turnstile";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { ALERT_CLASS, FIELD_CLASS, TEXT_BUTTON_CLASS } from "./field-class";

interface ForgotPasswordProps {
  /** What was in the sign-in form's email box, to start from. */
  email: string;
  /** Public Cloudflare Turnstile key; empty = no box (only while Supabase CAPTCHA is off). */
  siteKey: string;
  /** Back to the sign-in form, with the email as it is now. */
  onBack: (email: string) => void;
}

/**
 * "Forgot password?": emails the reset link of the staff member's Fermi
 * account. The link opens the merchant app's reset page, so the new password
 * is set there and is then the console's password too. The answer is the same
 * whether or not the email has a login, so the form tells a stranger nothing.
 */
export function ForgotPassword({ email: startEmail, siteKey, onBack }: ForgotPasswordProps) {
  const { sendPasswordReset } = useAdminAuth();
  const [email, setEmail] = useState(startEmail);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaFailed, setCaptchaFailed] = useState(false);
  const [captchaRun, setCaptchaRun] = useState(0);
  const captchaReady = siteKey === "" || captchaToken !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const answer = await sendPasswordReset(email.trim(), captchaToken ?? undefined);
      if (answer.error) setError(answer.error);
      else setSentTo(email.trim());
    } catch (err: unknown) {
      setError(err instanceof Error ? `Could not send the link: ${err.message}` : "Could not send the link. Try again.");
    } finally {
      setSending(false);
      // A token works once: Send waits for the next one.
      setCaptchaToken(null);
      captchaRef.current?.reset();
    }
  };

  const back = (
    <button type="button" onClick={() => onBack(email)} className={`inline-flex items-center gap-1.5 text-sm ${TEXT_BUTTON_CLASS}`}>
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Back to sign in
    </button>
  );

  if (sentTo) {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl bg-emerald-100 p-3 text-sm text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200" role="status">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p>
            If <span className="font-semibold">{sentTo}</span> has a Fermi login, a reset link is on its way. Open it, set a
            new password, then come back here and sign in with it.
          </p>
        </div>
        <p className="text-xs text-foreground/70">No email after a few minutes? Check the spam folder, then ask again.</p>
        {back}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">Reset your password</h2>
        <p className="text-sm text-foreground/70">
          We email you a link. You set the new password in the Fermi merchant app, and it works here too.
        </p>
      </div>

      {error && (
        <div role="alert" className={ALERT_CLASS}>
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="reset-email" className="text-sm font-medium text-foreground">
          Email
        </label>
        <input
          id="reset-email"
          type="email"
          placeholder="admin@usefermi.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className={FIELD_CLASS}
        />
      </div>

      <TurnstileBox
        key={captchaRun}
        ref={captchaRef}
        siteKey={siteKey}
        onToken={(token) => {
          setCaptchaToken(token);
          if (token) setCaptchaFailed(false);
        }}
        onFailure={() => setCaptchaFailed(true)}
        language="en"
        frameClassName="rounded-xl border border-[var(--card-border)] bg-white"
      />
      {captchaFailed && (
        <div role="alert" className="flex items-center justify-between gap-3 text-sm text-red-800 dark:text-red-300">
          <span>The security check did not finish, so Send is off. If it fails again, refresh the page.</span>
          <button
            type="button"
            onClick={() => {
              setCaptchaFailed(false);
              setCaptchaRun((run) => run + 1);
            }}
            className={`shrink-0 ${TEXT_BUTTON_CLASS}`}
          >
            Try again
          </button>
        </div>
      )}

      <button
        type="submit"
        disabled={sending || !captchaReady}
        className="w-full h-11 rounded-xl bg-[#1E1E1E] text-white font-semibold text-sm hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {sending && <Loader2 className="w-4 h-4 animate-spin" />}
        {sending ? "Sending..." : "Email me a reset link"}
      </button>

      <div className="flex justify-center">{back}</div>
    </form>
  );
}
