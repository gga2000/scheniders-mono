"use client";

import { useState } from "react";
import { ArrowUpRight, KeyRound, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { BUTTON, BUTTON_DARK, CARD_TITLE, META_SYSTEM_USERS_URL } from "@/components/ads/page/ads-ui";

interface SetupConnectProps {
    checking: boolean;
    /** Meta's own reason when it refused the token. */
    error: string | null;
    /** Null when the setup opened straight on this step (a new token for a saved link). */
    onBack: (() => void) | null;
    onSubmit: (token: string) => void;
}

/** Meta's tokens are long; the server refuses anything shorter (api/settings/meta-ads). */
const MIN_TOKEN = 21;

/** Step 1: make a read-only system-user token in Meta, paste it, and we list the accounts it can read. */
export function SetupConnect({ checking, error, onBack, onSubmit }: SetupConnectProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [token, setToken] = useState("");
    const [touched, setTouched] = useState(false);
    const clean = token.trim();
    const short = clean.length < MIN_TOKEN;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                setTouched(true);
                if (!short) onSubmit(clean);
            }}
        >
            <h2 className={cn(CARD_TITLE, "text-[20px]")} dir={dir}>{t("adsPage.setup.connect.title")}</h2>
            <p className="mt-1.5 max-w-2xl text-left text-[14px] leading-relaxed text-muted" dir={dir}>{t("adsPage.setup.connect.sub")}</p>

            <ol className="mt-6 space-y-3">
                {(["how1", "how2", "how3"] as const).map((k, i) => (
                    <li key={k} className="flex items-start gap-3">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--card-border)] text-[12px] font-semibold">{i + 1}</span>
                        <span className="pt-0.5 text-left text-[13.5px] leading-relaxed" dir={dir}>{t(`adsPage.setup.connect.${k}`)}</span>
                    </li>
                ))}
            </ol>
            <a href={META_SYSTEM_USERS_URL} target="_blank" rel="noopener noreferrer" className={cn(BUTTON, "mt-4")}>
                {t("adsPage.setup.connect.openSettings")}
                <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>

            <label className="mt-7 block">
                <span className="flex items-center gap-2 text-left text-[13.5px] font-semibold" dir={dir}>
                    <KeyRound className="size-4 text-muted" aria-hidden="true" />
                    {t("adsPage.setup.connect.token")}
                </span>
                <textarea
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    onBlur={() => setTouched(true)}
                    rows={3}
                    dir="ltr"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={t("adsPage.setup.connect.tokenPlaceholder")}
                    aria-invalid={touched && short}
                    className="mt-2 w-full resize-none rounded-xl border border-[var(--card-border)] bg-transparent px-3.5 py-3 font-mono text-[12.5px] leading-relaxed outline-none transition-colors focus:border-stone-500"
                    data-testid="ads-token-input"
                />
            </label>
            <p className={cn("mt-1.5 text-left text-[12.5px]", touched && short && clean.length > 0 ? "text-rose-600" : "text-muted")} dir={dir}>
                {touched && short && clean.length > 0 ? t("adsPage.setup.connect.tooShort") : t("adsPage.setup.connect.tokenHelp")}
            </p>
            {error && (
                <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-[13px] text-rose-700 dark:text-rose-300" dir={dir} role="alert">
                    {t("adsPage.setup.connect.failed", { error })}
                </p>
            )}

            <div className="mt-7 flex items-center justify-between gap-3">
                {onBack ? (
                    <button type="button" onClick={onBack} className={BUTTON}>
                        {t("adsPage.setup.back")}
                    </button>
                ) : (
                    <span />
                )}
                <button type="submit" disabled={checking || clean.length === 0} className={BUTTON_DARK} data-testid="ads-token-next">
                    {checking && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                    {checking ? t("adsPage.setup.connect.checking") : t("adsPage.setup.connect.next")}
                </button>
            </div>
        </form>
    );
}
