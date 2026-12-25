"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatWhole } from "@/components/finances/summary/money";
import type { MetaAdAccount } from "@/hooks/use-meta-ads";
import { BUTTON, BUTTON_DARK, CARD_TITLE, PILL, PILL_BAD, PILL_GOOD, PILL_QUIET } from "@/components/ads/page/ads-ui";
import { useErrorText } from "@/hooks/use-error-text";

interface SetupAccountProps {
    accounts: readonly MetaAdAccount[] | null;
    loading: boolean;
    error: string | null;
    currentId: string | null;
    selected: string | null;
    onSelect: (id: string) => void;
    rate: number;
    onRate: (rate: number) => void;
    onBack: () => void;
    onSubmit: (id: string) => void;
    /** Where the list came from: a token's accounts, or the accounts shared with Fermi that go to this store. */
    source: "token" | "partner";
}

const RATE_MIN = 1000;
const RATE_MAX = 3000;
/** Meta's account_status codes that mean the account cannot run ads. */
const DISABLED = new Set([2, 101]);

/** Spend is read in dollars and priced at the shop's rate (lib/meta-ads-sync), so only dollar accounts can be linked for now. */
function usable(account: MetaAdAccount): boolean {
    return account.currency === "USD";
}

/** Step 2: the ad accounts the token can read (or that the shop shared with Fermi), as cards, and the shop's dollar rate. */
export function SetupAccount(props: SetupAccountProps) {
    const { t } = useLanguage();
    const readable = useErrorText();
    const dir = useTextDir();
    const { accounts, selected, onSelect } = props;

    // Preselect the linked account, else the first active dollar account.
    useEffect(() => {
        if (!accounts || (selected && accounts.some((a) => a.id === selected && usable(a)))) return;
        const pick = accounts.find((a) => usable(a) && a.status === 1) ?? accounts.find(usable);
        if (pick) onSelect(pick.id);
    }, [accounts, selected, onSelect]);

    const validRate = Number.isInteger(props.rate) && props.rate >= RATE_MIN && props.rate <= RATE_MAX;
    const chosen = accounts?.find((a) => a.id === selected && usable(a)) ?? null;

    return (
        <div>
            <h2 className={cn(CARD_TITLE, "text-[20px]")} dir={dir}>{t("adsPage.setup.account.title")}</h2>
            <p className="mt-1.5 text-left text-[14px] text-muted" dir={dir}>{props.source === "partner" ? t("adsPage.setup.account.subShared") : t("adsPage.setup.account.sub")}</p>

            {props.loading ? (
                <p className="mt-8 flex items-center gap-2 text-[13.5px] text-muted" dir={dir}>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    {t("adsPage.setup.account.loading")}
                </p>
            ) : props.error ? (
                <p className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-[13px] text-rose-700 dark:text-rose-300" dir={dir} role="alert">
                    {t("adsPage.setup.connect.failed", { error: readable(props.error) })}
                </p>
            ) : accounts && accounts.length === 0 ? (
                <p className="mt-6 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-left text-[13px] text-amber-900 dark:text-amber-100" dir={dir}>
                    {props.source === "partner" ? t("adsPage.setup.share.noneBody") : t("adsPage.setup.account.none")}
                </p>
            ) : (
                <div className="mt-6 grid gap-3" role="radiogroup" aria-label={t("adsPage.setup.account.title")}>
                    {(accounts ?? []).map((a) => {
                        const ok = usable(a);
                        const on = a.id === selected && ok;
                        const status =
                            a.status === 1 ? (
                                <span className={cn(PILL, PILL_GOOD)}>{t("adsPage.setup.account.active")}</span>
                            ) : DISABLED.has(a.status) ? (
                                <span className={cn(PILL, PILL_BAD)}>{t("adsPage.setup.account.disabled")}</span>
                            ) : (
                                <span className={cn(PILL, PILL_QUIET)}>{t("adsPage.setup.account.attention")}</span>
                            );
                        return (
                            <button
                                key={a.id}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={!ok}
                                onClick={() => onSelect(a.id)}
                                className={cn(
                                    "flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors",
                                    on ? "border-stone-900 ring-1 ring-stone-900 dark:border-[#dcfb3a] dark:ring-[#dcfb3a]" : "border-[var(--card-border)] hover:border-stone-400",
                                    !ok && "cursor-not-allowed opacity-60 hover:border-[var(--card-border)]",
                                )}
                                data-account={a.id}
                            >
                                <span
                                    className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-stone-900 dark:border-[#dcfb3a]" : "border-stone-300")}
                                    aria-hidden="true"
                                >
                                    {on && <span className="size-2.5 rounded-full bg-stone-900 dark:bg-[#dcfb3a]" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[14.5px] font-semibold" dir="auto">{a.name}</span>
                                    <span className="mt-0.5 block text-[12.5px] text-muted">
                                        <span dir="ltr" className="tabular-nums">act_{a.id}</span>
                                        {a.businessName && <span dir="auto"> · {a.businessName}</span>}
                                    </span>
                                    {!ok && (
                                        <span className="mt-1 block text-[12.5px] text-amber-800 dark:text-amber-200" dir={dir}>
                                            {t("adsPage.setup.account.notUsd", { currency: a.currency })}
                                        </span>
                                    )}
                                </span>
                                <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                                    {a.id === props.currentId && <span className={cn(PILL, PILL_QUIET)}>{t("adsPage.setup.account.current")}</span>}
                                    <span className={cn(PILL, PILL_QUIET)} dir="ltr">{a.currency}</span>
                                    {status}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="mt-7 border-t border-[var(--card-border)] pt-6">
                <label className="block max-w-sm">
                    <span className="text-left text-[13.5px] font-semibold" dir={dir}>{t("adsPage.setup.account.rate")}</span>
                    <span className="mt-2 flex items-center gap-2">
                        <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            value={String(props.rate)}
                            onChange={(e) => props.onRate(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)}
                            aria-invalid={!validRate}
                            className="w-32 rounded-xl border border-[var(--card-border)] bg-transparent px-3.5 py-2.5 text-[15px] font-semibold tabular-nums outline-none focus:border-stone-500"
                            data-testid="ads-setup-rate"
                        />
                        <span className="text-[13.5px] text-muted">{t("common.iqd")}</span>
                    </span>
                </label>
                <p className={cn("mt-2 text-left text-[12.5px]", validRate ? "text-muted" : "text-rose-600")} dir={dir}>
                    {validRate
                        ? t("adsPage.setup.account.rateExample", { amount: `${formatWhole(props.rate * 100)} ${t("common.iqd")}` })
                        : t("adsPage.account.rate.invalid")}
                </p>
            </div>

            <div className="mt-7 flex items-center justify-between gap-3">
                <button type="button" onClick={props.onBack} className={BUTTON}>
                    {t("adsPage.setup.back")}
                </button>
                <button
                    type="button"
                    disabled={!chosen || !validRate}
                    onClick={() => chosen && props.onSubmit(chosen.id)}
                    className={BUTTON_DARK}
                    data-testid="ads-account-next"
                >
                    {t("adsPage.setup.account.next")}
                </button>
            </div>
        </div>
    );
}
