"use client";

import { useState, type ComponentProps } from "react";
import { ArrowUpRight, Handshake, KeyRound, Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { BUTTON, BUTTON_DARK, CARD_TITLE, META_SYSTEM_USERS_URL } from "@/components/ads/page/ads-ui";
import { SetupShare } from "./setup-share";
import { useErrorText } from "@/hooks/use-error-text";

type ConnectWay = "share" | "token";

interface SetupConnectProps {
    checking: boolean;
    /** Meta's own reason when it refused the token. */
    error: string | null;
    /** Null when the setup opened straight on this step (a new token for a saved link). */
    onBack: (() => void) | null;
    onSubmit: (token: string) => void;
    /** «Share with Fermi» while it is switched on; null leaves the token way only. */
    share: Omit<ComponentProps<typeof SetupShare>, "onBack"> | null;
}

/** Meta's tokens are long; the server refuses anything shorter (api/settings/meta-ads). */
const MIN_TOKEN = 21;

const WAYS: { way: ConnectWay; icon: LucideIcon }[] = [
    { way: "share", icon: Handshake },
    { way: "token", icon: KeyRound },
];

/**
 * Step 1. With «share with Fermi» on, two ways: share the ad account with
 * Fermi's Meta business (first, the easy one), or paste a read-only token.
 * Without it, the token way: make a system-user token in Meta, paste it, and
 * we list the accounts it can read.
 */
export function SetupConnect({ checking, error, onBack, onSubmit, share }: SetupConnectProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [way, setWay] = useState<ConnectWay>(share ? "share" : "token");

    return (
        <div>
            <h2 className={cn(CARD_TITLE, "text-[20px]")} dir={dir}>{t("adsPage.setup.connect.title")}</h2>
            <p className="mt-1.5 max-w-2xl text-left text-[14px] leading-relaxed text-muted" dir={dir}>
                {share ? t("adsPage.setup.connect.subWays") : t("adsPage.setup.connect.sub")}
            </p>
            {share && (
                <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("adsPage.setup.connect.title")}>
                    {WAYS.map(({ way: w, icon: Icon }) => (
                        <button
                            key={w}
                            type="button"
                            role="radio"
                            aria-checked={way === w}
                            onClick={() => setWay(w)}
                            className={cn(
                                "flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors",
                                way === w ? "border-stone-900 bg-stone-900/[0.03] dark:border-stone-50 dark:bg-white/[0.04]" : "border-[var(--card-border)] hover:border-stone-400",
                            )}
                            data-testid={`ads-way-${w}`}
                        >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)]">
                                <Icon className="size-[18px]" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                                <span className="flex flex-wrap items-center gap-2">
                                    <span className="text-[14px] font-semibold" dir={dir}>{t(`adsPage.setup.way.${w}`)}</span>
                                    {w === "share" && (
                                        <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300" dir={dir}>
                                            {t("adsPage.setup.way.easiest")}
                                        </span>
                                    )}
                                </span>
                                <span className="mt-0.5 block text-left text-[12.5px] text-muted" dir={dir}>{t(`adsPage.setup.way.${w}.body`)}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
            <div className="mt-6">
                {share && way === "share" ? (
                    <SetupShare {...share} onBack={onBack} />
                ) : (
                    <TokenForm checking={checking} error={error} onBack={onBack} onSubmit={onSubmit} explain={share !== null} />
                )}
            </div>
        </div>
    );
}

interface TokenFormProps {
    checking: boolean;
    error: string | null;
    onBack: (() => void) | null;
    onSubmit: (token: string) => void;
    /** Under the two ways the header no longer says what the token is for, so the form does. */
    explain: boolean;
}

function TokenForm({ checking, error, onBack, onSubmit, explain }: TokenFormProps) {
    const { t } = useLanguage();
    const readable = useErrorText();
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
            {explain && <p className="mb-5 max-w-2xl text-left text-[13.5px] leading-relaxed text-muted" dir={dir}>{t("adsPage.setup.connect.sub")}</p>}
            <ol className="space-y-3">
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
                    {t("adsPage.setup.connect.failed", { error: readable(error) })}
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
