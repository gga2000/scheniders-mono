import { CircleAlert, Loader2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/** The second page of the "confirm your email" window: the right address, when the account's own has a typo. */
export function ConfirmEmailFix({
    typed,
    onType,
    busy,
    problem,
    onSave,
    onBack,
}: {
    typed: string;
    onType: (next: string) => void;
    busy: boolean;
    problem: string | null;
    onSave: () => void;
    onBack: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSave();
            }}
        >
            <div>
                <label htmlFor="confirm-email-right" dir={dir} className="block text-left text-sm font-medium text-foreground">
                    {t("confirmEmail.right")}
                </label>
                <input
                    id="confirm-email-right"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoFocus
                    dir="ltr"
                    value={typed}
                    onChange={(e) => onType(e.target.value)}
                    disabled={busy}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? "confirm-email-problem" : "confirm-email-note"}
                    className="mt-2 h-12 w-full rounded-2xl border border-border bg-background px-4 text-left text-base text-foreground outline-none transition-colors focus:border-foreground aria-invalid:border-red-600"
                />
                {problem ? (
                    <p id="confirm-email-problem" role="alert" className="mt-2 flex items-start gap-2 text-sm font-medium text-red-700 dark:text-red-300">
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span dir={dir} className="text-left">{problem}</span>
                    </p>
                ) : (
                    <p id="confirm-email-note" dir={dir} className="mt-2 text-left text-sm leading-relaxed text-muted-foreground">
                        {t("signup.fix.emailNote")}
                    </p>
                )}
            </div>
            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={onBack}
                    disabled={busy}
                    className="h-12 shrink-0 rounded-2xl border border-border px-5 text-[15px] font-semibold text-foreground transition-colors hover:border-foreground disabled:opacity-50"
                >
                    {t("signup.fix.formBack")}
                </button>
                <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span dir={dir}>{t(busy ? "signup.fix.saving" : "signup.fix.saveEmail")}</span>
                </button>
            </div>
        </form>
    );
}
