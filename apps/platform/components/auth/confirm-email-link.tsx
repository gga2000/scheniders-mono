import { CircleAlert, CircleCheck, Loader2, Pencil } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/** The first page of the "confirm your email" window: where the link went, a way to fix that address, and sending it again. */
export function ConfirmEmailLink({
    email,
    mailed,
    busy,
    done,
    problem,
    waitLeft,
    onSend,
    onFix,
}: {
    email: string;
    /** A link went out before; false when the first mail could not. */
    mailed: boolean;
    busy: boolean;
    done: string | null;
    problem: string | null;
    /** Seconds until the auth server mails this address again. */
    waitLeft: number;
    onSend: () => void;
    onFix: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <>
            <div>
                <p dir={dir} className="text-left text-sm text-muted-foreground">{t(mailed ? "confirmEmail.sentTo" : "confirmEmail.goesTo")}</p>
                <div className="mt-2 flex items-center gap-3 rounded-2xl border border-border bg-background py-2 pl-4 pr-2">
                    <span dir="ltr" data-testid="confirm-email-address" className="min-w-0 flex-1 break-all text-left text-[15px] font-semibold text-foreground">
                        {email}
                    </span>
                    <button
                        type="button"
                        onClick={onFix}
                        disabled={busy}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-(--card-bg) px-3 text-[13px] font-semibold text-foreground transition-colors hover:border-foreground disabled:opacity-50"
                    >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("confirmEmail.fix")}
                    </button>
                </div>
            </div>
            <p dir={dir} className="text-left text-sm leading-relaxed text-muted-foreground">{t("confirmEmail.how")}</p>
            {done && (
                <p role="status" className="flex items-start gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span dir={dir} className="text-left">{done}</span>
                </p>
            )}
            {problem && (
                <p role="alert" className="flex items-start gap-2 text-sm font-medium text-red-700 dark:text-red-300">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span dir={dir} className="text-left">{problem}</span>
                </p>
            )}
            <button
                type="button"
                onClick={onSend}
                disabled={busy || waitLeft > 0}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span dir={dir}>
                    {busy
                        ? t("signup.confirmSending")
                        : waitLeft > 0
                          ? t("signup.confirmResendIn", { seconds: waitLeft })
                          : t(mailed ? "signup.confirmResend" : "confirmEmail.send")}
                </span>
            </button>
        </>
    );
}
