"use client";

import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Shield, Loader2 } from "lucide-react";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { TurnstileBox, type TurnstileHandle } from "@scheniders/ui/turnstile";
import { GoogleMark } from "@scheniders/ui/google-mark";
import { GOOGLE_SIGN_IN_FAILED, NO_CONSOLE_ACCESS, SIGN_IN_ENDED, WRONG_PASSWORD_HINT } from "@/lib/staff-sign-in";
import { NEXT_PAGE, pageAfterSignIn } from "@/lib/page-after-sign-in";
import { holdsLiveSignIn } from "@/lib/admin-fetch";
import { FIELD_CLASS, TEXT_BUTTON_CLASS } from "./field-class";
import { PasswordField } from "./password-field";
import { ForgotPassword } from "./forgot-password";

// Public Cloudflare Turnstile key. Unset = no box (only while Supabase CAPTCHA is off).
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

/** The reason in the address the console sent staff here with, if any. */
function sentHereFor(): string {
  return new URLSearchParams(window.location.search).get("error") ?? "";
}

/** The console page staff asked for before the console sent them here, or Home. */
function pageAsked(): string {
  return pageAfterSignIn(new URLSearchParams(window.location.search).get(NEXT_PAGE));
}

/** The address does not change while the login page is open. */
const unwatched = () => () => {};

/** Why the console sent staff here (middleware.ts, app/auth/callback), in words they can act on. */
const SENT_HERE = new Map([
  ["expired", SIGN_IN_ENDED],
  ["forbidden", NO_CONSOLE_ACCESS],
  ["google", GOOGLE_SIGN_IN_FAILED],
]);

export default function LoginPage() {
  const router = useRouter();
  const { user, signIn, signInWithGoogle, isLoading: authLoading } = useAdminAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The auth server refused the email and password pair itself: the alert
  // adds where the password comes from and a way to reset it.
  const [wrongPassword, setWrongPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // The browser is on its way to Google: the button says so and stays off.
  const [leavingForGoogle, setLeavingForGoogle] = useState(false);
  // "Forgot password?" swaps the form for the reset-link form.
  const [forgot, setForgot] = useState(false);
  const captchaRef = useRef<TurnstileHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captchaReady = TURNSTILE_SITE_KEY === "" || captchaToken !== null;
  // The security check could not run (its script was blocked, or Cloudflare
  // refused it): Sign in stays off, so say why and offer to run it again.
  const [captchaFailed, setCaptchaFailed] = useState(false);
  const [captchaRun, setCaptchaRun] = useState(0);
  const onCaptchaToken = (token: string | null) => {
    setCaptchaToken(token);
    if (token) setCaptchaFailed(false);
  };

  // Read from the address itself, after the server's render (no Suspense needed).
  const sentHere = SENT_HERE.get(useSyncExternalStore(unwatched, sentHereFor, () => "")) ?? null;

  // A sign-in the console just ended is not sent back in: if ending it failed,
  // the console would send it here again, round and round. A sign-in made
  // since, in this tab or another, goes on (round 16: a second tab kept saying
  // "Your sign-in ended" after staff signed in on the first).
  useEffect(() => {
    if (!user) return;
    if (sentHereFor() !== "expired") {
      router.push(pageAsked());
      return;
    }
    let current = true;
    holdsLiveSignIn().then(
      (live) => {
        if (current && live) router.push(pageAsked());
      },
      // Could not check: the page stays, and its form still signs in.
      (error: unknown) => console.error("[login] Could not check the sign-in", error),
    );
    return () => {
      current = false;
    };
  }, [user, router]);

  // Back from Google with the browser's back button: the page comes back
  // from the browser's cache as it was left, with the Google button still
  // saying it is opening Google.
  useEffect(() => {
    const cameBack = (event: PageTransitionEvent) => {
      if (event.persisted) setLeavingForGoogle(false);
    };
    window.addEventListener("pageshow", cameBack);
    return () => window.removeEventListener("pageshow", cameBack);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWrongPassword(false);
    setLoading(true);

    try {
      const result = await signIn(email, password, captchaToken ?? undefined);
      if (result.error) {
        setError(result.error);
        setWrongPassword(result.wrongPassword);
      } else {
        router.refresh();
        router.push(pageAsked());
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? `Could not sign in: ${err.message}` : "Could not sign in. Try again.");
    } finally {
      setLoading(false);
      // A token works once. The box may not be on screen to drop it: the
      // spinner stands in for the card while a sign-in runs, so a new box
      // comes back and Sign in waits for its token.
      setCaptchaToken(null);
      captchaRef.current?.reset();
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setWrongPassword(false);
    setLeavingForGoogle(true);
    try {
      const result = await signInWithGoogle(pageAsked());
      if (result.error) {
        setError(result.error);
        setLeavingForGoogle(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? `Could not open Google: ${err.message}` : "Could not open Google. Try again.");
      setLeavingForGoogle(false);
    }
  };

  const openForgot = () => {
    setError(null);
    setWrongPassword(false);
    setForgot(true);
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-foreground-muted" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-3xl shadow-[0_4px_24px_rgba(0,0,0,0.08)] border border-[var(--card-border)] p-8 space-y-6">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#1E1E1E] text-white flex items-center justify-center shadow-lg">
            <Shield className="w-7 h-7" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-[#1E1E1E]">Fermi Admin</h1>
            <p className="text-sm text-[#6B6B6B] mt-1">
              Sign in to the staff console
            </p>
          </div>
        </div>

        {forgot ? (
          <ForgotPassword
            email={email}
            siteKey={TURNSTILE_SITE_KEY}
            onBack={(typed) => {
              setEmail(typed);
              setForgot(false);
            }}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={leavingForGoogle || loading}
              className="w-full h-11 rounded-xl border border-[#D6D3D1] bg-white text-sm font-semibold text-[#1E1E1E] hover:bg-[#FAFAF9] hover:border-[#A8A29E] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
            >
              {leavingForGoogle ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleMark className="w-[18px] h-[18px]" />}
              {leavingForGoogle ? "Opening Google..." : "Continue with Google"}
            </button>

            <div className="flex items-center gap-3 text-xs text-[#9A9A9A]">
              <span className="h-px flex-1 bg-[#ECE8E3]" />
              or with your password
              <span className="h-px flex-1 bg-[#ECE8E3]" />
            </div>

            {/* Error. The card stays white in dark mode, so its red is the light one. */}
            {(error ?? sentHere) && (
              <div role="alert" className="p-3 rounded-xl bg-red-500/5 border border-red-200 text-sm text-[#991B1B] leading-relaxed">
                {wrongPassword && error ? (
                  <>
                    <span className="font-semibold">{error}</span> {WRONG_PASSWORD_HINT}{" "}
                    <button type="button" onClick={openForgot} className={TEXT_BUTTON_CLASS}>
                      reset it
                    </button>
                    .
                  </>
                ) : (
                  (error ?? sentHere)
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-sm font-medium text-[#1E1E1E]">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="admin@usefermi.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className={FIELD_CLASS}
                />
              </div>

              <PasswordField value={password} onChange={setPassword} onForgot={openForgot} />

              <TurnstileBox
                key={captchaRun}
                ref={captchaRef}
                siteKey={TURNSTILE_SITE_KEY}
                onToken={onCaptchaToken}
                onFailure={() => setCaptchaFailed(true)}
                language="en"
                frameClassName="rounded-xl border border-[#E7E5E4] bg-white"
              />
              {captchaFailed && (
                <div role="alert" className="flex items-center justify-between gap-3 text-sm text-[#991B1B]">
                  <span>The security check did not finish, so Sign in is off. If it fails again, refresh the page.</span>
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
                disabled={loading || leavingForGoogle || !captchaReady}
                className="w-full h-11 rounded-xl bg-[#1E1E1E] text-white font-semibold text-sm hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
