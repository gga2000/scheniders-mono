"use client";

import { useCallback, useRef, useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { TurnstileBox, type TurnstileHandle } from "@scheniders/ui/turnstile";
import type { TurnstileErrorKind } from "@scheniders/shared/turnstile-errors";
import { publicEnv as env } from "@/lib/env-public";
import { reportError } from "@/lib/report-error";
import { useLanguage, useTextDir } from "@/hooks/use-language";

const SITE_KEY = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/**
 * CAPTCHA state for an auth form. Supabase Auth refuses sign-in, sign-up and
 * reset requests without a valid token once its CAPTCHA protection is on.
 * Each token works once: call `reset()` after every attempt, pass or fail.
 */
export function useAuthCaptcha() {
    const ref = useRef<TurnstileHandle>(null);
    const [token, setToken] = useState<string | null>(null);
    /** Why the check could not run, until a token arrives. */
    const [failed, setFailed] = useState<TurnstileErrorKind | null>(null);
    const waiters = useRef<((token: string | undefined) => void)[]>([]);
    const settle = useCallback((value: string | undefined) => {
        for (const resolve of waiters.current.splice(0)) resolve(value);
    }, []);
    const reset = useCallback(() => ref.current?.reset(), []);
    const onToken = useCallback((next: string | null) => {
        setToken(next);
        if (next) {
            setFailed(null);
            settle(next);
        }
    }, [settle]);
    const onFailure = useCallback(({ kind, code }: { kind: TurnstileErrorKind; code: string | null }) => {
        setFailed(kind);
        settle(undefined);
        // A setup error blocks every sign-in and sign-up on this address until
        // someone fixes the widget in Cloudflare, so the team hears of it now.
        if (kind === "setup") {
            reportError(new Error(`Turnstile setup error ${code ?? "unknown"} on ${window.location.hostname}`), {
                tags: { feature: "auth-captcha", turnstile_code: code ?? "unknown" },
                fingerprint: ["turnstile-setup-error", code ?? "unknown", window.location.hostname],
            });
        }
    }, [settle]);
    /**
     * Throws away the current token and waits for the next one. For flows that
     * need two checks in a row (sign-up: our server, then Supabase sign-in).
     * Resolves undefined when no CAPTCHA is configured, the check fails, or no
     * token arrives within `timeoutMs`.
     */
    const fresh = useCallback(
        (timeoutMs = 20_000): Promise<string | undefined> => {
            if (SITE_KEY.length === 0) return Promise.resolve(undefined);
            return new Promise((resolve) => {
                const timer = setTimeout(() => {
                    waiters.current = waiters.current.filter((w) => w !== done);
                    resolve(undefined);
                }, timeoutMs);
                const done = (value: string | undefined) => {
                    clearTimeout(timer);
                    resolve(value);
                };
                waiters.current.push(done);
                ref.current?.reset();
            });
        },
        [],
    );
    return {
        enabled: SITE_KEY.length > 0,
        /** True when the form may submit: no CAPTCHA configured, or a token is ready. */
        ready: SITE_KEY.length === 0 || token !== null,
        token: token ?? undefined,
        failed,
        reset,
        fresh,
        ref,
        onToken,
        onFailure,
    };
}

export function AuthCaptcha({ captcha, className }: { captcha: ReturnType<typeof useAuthCaptcha>; className?: string }) {
    const { language, t } = useLanguage();
    const dir = useTextDir();
    const [shown, setShown] = useState(false);
    if (!captcha.enabled) return null;
    return (
        <div className={className}>
            {shown && (
                <p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-[#1E1E1E]">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#8A847A]" />
                    <span dir={dir} className="text-left">{t("auth.captcha.prompt")}</span>
                </p>
            )}
            <TurnstileBox
                ref={captcha.ref}
                siteKey={SITE_KEY}
                onToken={captcha.onToken}
                onFailure={captcha.onFailure}
                onVisibleChange={setShown}
                language={language}
                frameClassName="rounded-2xl border border-[#ECE8DD] bg-[#FAF8F3]"
            />
            {captcha.failed && (
                <p role="alert" className="flex items-start gap-2 text-[13px] text-[#8A3B12]">
                    <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
                    <span dir={dir} className="text-left">
                        {t(captcha.failed === "setup" ? "auth.captcha.setupFailed" : "auth.captcha.failed")}
                    </span>
                </p>
            )}
        </div>
    );
}
