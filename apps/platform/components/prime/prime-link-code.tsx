"use client";

// The store proves the Prime account it links is its own (D-01, Ali's pick):
// we send a 6-digit code on WhatsApp to the phone ON that Prime account,
// shown by its last two digits only («للرقم المربوط ببرايم 07•• ••• ••67»:
// the store may have typed someone else's account, TI-R3-04), and the store
// types it in six boxes. Another code can go once the countdown ends. The parent
// gives each code sent its own key, so a new code starts empty boxes and a
// fresh countdown.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link2, Loader2, MessageCircle } from "lucide-react";
import { toLatinDigits } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

const CODE_LENGTH = 6;

const BUTTON =
    "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-[var(--ink)] text-white hover:opacity-90`;
const LINK = "text-xs text-muted hover:text-foreground disabled:opacity-60 disabled:hover:text-muted-foreground";

/** «0:42» */
function clock(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function PrimeLinkCode({
    phone,
    sent,
    resendIn,
    pending,
    error,
    onSend,
    onSubmit,
    onChangePhone,
}: {
    /** The phone on the Prime account, by its last two digits only. */
    phone: string;
    /** A code the store can still type is out. */
    sent: boolean;
    /** Seconds until another code may go, as the server counted them. */
    resendIn: number;
    pending: boolean;
    error: ReactNode;
    onSend: () => void;
    onSubmit: (code: string) => void;
    onChangePhone: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [code, setCode] = useState("");
    const [focused, setFocused] = useState(false);
    const [resendAt] = useState(() => Date.now() + resendIn * 1000);
    const [now, setNow] = useState(() => Date.now());
    const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

    useEffect(() => {
        if (resendAt <= Date.now()) return;
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [resendAt]);

    const submit = (e: FormEvent): void => {
        e.preventDefault();
        if (code.length === CODE_LENGTH && !pending) onSubmit(code);
    };

    return (
        <form data-guide="prime-request" onSubmit={submit} className="mt-6 grid gap-3 text-left" data-testid="prime-link-code">
            <div className="grid gap-1 rounded-2xl bg-[var(--background)] p-4">
                <span dir={dir} className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-[#315EA8] text-white">
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    {t(sent ? "prime.link.code.sentTitle" : "prime.link.code.proveTitle")}
                </span>
                <span dir={dir} className="text-sm text-muted">
                    {t(sent ? "prime.link.code.sentTo" : "prime.link.code.proveBody")}{" "}
                    <span dir="ltr" className="font-semibold tabular-nums text-foreground">
                        {phone}
                    </span>
                </span>
            </div>

            {sent ? (
                <>
                    <label htmlFor="prime-link-code" className="sr-only">
                        {t("prime.link.code.label")}
                    </label>
                    <div className="relative" dir="ltr">
                        <div className="grid grid-cols-6 gap-2" aria-hidden="true">
                            {Array.from({ length: CODE_LENGTH }, (_, i) => (
                                <span
                                    key={i}
                                    className={cn(
                                        "grid h-12 place-items-center rounded-xl border text-lg font-semibold tabular-nums text-foreground",
                                        focused && i === Math.min(code.length, CODE_LENGTH - 1)
                                            ? "border-[var(--ink)] ring-2 ring-primary"
                                            : "border-[var(--card-border)]",
                                    )}
                                >
                                    {code[i] ?? ""}
                                </span>
                            ))}
                        </div>
                        <input
                            id="prime-link-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus
                            value={code}
                            onChange={(e) => setCode(toLatinDigits(e.target.value).replace(/\D/g, "").slice(0, CODE_LENGTH))}
                            onFocus={() => setFocused(true)}
                            onBlur={() => setFocused(false)}
                            disabled={pending}
                            maxLength={12}
                            data-testid="prime-link-code-input"
                            className="absolute inset-0 h-full w-full cursor-text opacity-0"
                        />
                    </div>
                    {error}
                    <button type="submit" disabled={pending || code.length !== CODE_LENGTH} className={PRIMARY}>
                        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
                        {t("prime.link.code.link")}
                    </button>
                    <button type="button" onClick={onSend} disabled={pending || wait > 0} className={LINK} data-testid="prime-link-code-resend">
                        <span dir={dir}>{wait > 0 ? t("prime.link.code.resendIn", { time: clock(wait) }) : t("prime.link.code.resend")}</span>
                    </button>
                </>
            ) : (
                <>
                    {error}
                    <button type="button" onClick={onSend} disabled={pending || wait > 0} className={PRIMARY} data-testid="prime-link-code-send">
                        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MessageCircle className="h-4 w-4" aria-hidden="true" />}
                        {wait > 0 ? t("prime.link.code.sendIn", { time: clock(wait) }) : t("prime.link.code.send")}
                    </button>
                </>
            )}

            <button type="button" onClick={onChangePhone} className={LINK}>
                <span dir={dir}>{t("prime.link.changePhone")}</span>
            </button>
        </form>
    );
}
