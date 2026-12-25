"use client";

import { useState } from "react";
import { Check, Eye, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import { formatTime } from "@/lib/order-format-utils";
import { formatWhole } from "@/components/finances/summary/money";
import { useMetaAdsRate, type MetaAdsConnection } from "@/hooks/use-meta-ads";
import { BUTTON, BUTTON_DARK, CARD, CARD_TITLE, PILL, PILL_BAD, PILL_GOOD } from "./ads-ui";
import { useErrorText } from "@/hooks/use-error-text";

interface AdsAccountCardProps {
    connection: MetaAdsConnection;
    healthy: boolean;
    /** Null for staff who may look but not change the link. */
    onChangeAccount: (() => void) | null;
    onNewToken: (() => void) | null;
    compact?: boolean;
    /** The summary's card opens the link tab. */
    onEdit?: () => void;
}

const RATE_MIN = 1000;
const RATE_MAX = 3000;

function AccountLine({ connection }: { connection: MetaAdsConnection }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <p className="mt-1 text-left text-[13px] text-muted" dir={dir}>
            <span dir="ltr" className="tabular-nums">act_{connection.ad_account_id}</span>
            {" · "}
            {t("adsPage.account.usd")}
            {" · "}
            {t("adsPage.account.rateLine", { amount: `${formatWhole(connection.usd_to_iqd)} ${t("common.iqd")}` })}
        </p>
    );
}

/** The linked ad account: its id, the dollar rate (editable), the token's health and the ways to change the link. */
export function AdsAccountCard({ connection, healthy, onChangeAccount, onNewToken, compact = false, onEdit }: AdsAccountCardProps) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const status = healthy ? (
        <span className={cn(PILL, PILL_GOOD)}>{t("adsPage.account.connected")}</span>
    ) : (
        <span className={cn(PILL, PILL_BAD)}>{t("adsPage.account.problem")}</span>
    );

    if (compact) {
        return (
            <section className={cn(CARD, "flex items-center gap-5 p-5")} data-testid="ads-account-card">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.account.title")}</h2>
                        {status}
                    </div>
                    <AccountLine connection={connection} />
                </div>
                {onEdit && (
                    <button type="button" onClick={onEdit} className={BUTTON}>
                        {t("adsPage.account.edit")}
                    </button>
                )}
            </section>
        );
    }

    const shared = connection.link_kind === "partner";
    const health = connection.tokenHealth;
    const tokenText = shared
        ? t("adsPage.account.shared")
        : !health
        ? t("adsPage.account.token.unknown")
        : !health.isValid || !health.hasAdsRead
          ? t("adsPage.account.token.bad")
          : health.expiresAt
            ? t("adsPage.account.token.expires", { date: formatBaghdadDate(health.expiresAt, language) })
            : t("adsPage.account.token.ok");

    return (
        <section className={cn(CARD, "p-6")} data-testid="ads-account-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.account.title")}</h2>
                        {status}
                    </div>
                    <AccountLine connection={connection} />
                </div>
                <div className="flex flex-wrap gap-2">
                    {onChangeAccount && (
                        <button type="button" onClick={onChangeAccount} className={BUTTON} data-testid="ads-change-account">
                            {t("adsPage.account.change")}
                        </button>
                    )}
                    {onNewToken && (
                        <button type="button" onClick={onNewToken} className={BUTTON} data-testid="ads-new-token">
                            {shared ? t("adsPage.account.otherWay") : t("adsPage.account.newToken")}
                        </button>
                    )}
                </div>
            </div>

            <dl className="mt-5 grid gap-4 border-t border-[var(--card-border)] pt-4 sm:grid-cols-3">
                <div>
                    <dt className="text-left text-[12px] text-muted" dir={dir}>{t("adsPage.account.rate")}</dt>
                    <dd className="mt-1">
                        <RateEditor current={connection.usd_to_iqd} canEdit={onChangeAccount !== null} />
                    </dd>
                </div>
                <div>
                    <dt className="text-left text-[12px] text-muted" dir={dir}>{shared ? t("adsPage.account.linkedBy") : t("adsPage.account.token")}</dt>
                    <dd className="mt-1 text-left text-[14px] font-medium" dir={dir}>{tokenText}</dd>
                </div>
                <div>
                    <dt className="text-left text-[12px] text-muted" dir={dir}>{t("adsPage.account.lastSync")}</dt>
                    <dd className="mt-1 text-left text-[14px] font-medium tabular-nums" dir={dir}>
                        {connection.last_synced_at
                            ? `${formatBaghdadDate(connection.last_synced_at, language)} ${formatTime(connection.last_synced_at, language)}`
                            : t("adsPage.synced.never")}
                    </dd>
                </div>
            </dl>
        </section>
    );
}

function RateEditor({ current, canEdit }: { current: number; canEdit: boolean }) {
    const { t } = useLanguage();
    const readable = useErrorText();
    const dir = useTextDir();
    const rate = useMetaAdsRate();
    const [draft, setDraft] = useState(String(current));
    const value = Number(draft);
    const valid = Number.isInteger(value) && value >= RATE_MIN && value <= RATE_MAX;
    const changed = valid && value !== current;

    if (!canEdit) return <span className="text-[14px] font-medium tabular-nums">{formatWhole(current)} {t("common.iqd")}</span>;
    return (
        <div>
            <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (changed) rate.mutate(value);
                }}
            >
                <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={draft}
                    onChange={(e) => {
                        setDraft(e.target.value.replace(/[^0-9]/g, ""));
                        rate.reset();
                    }}
                    aria-label={t("adsPage.account.rate")}
                    aria-invalid={!valid}
                    className="w-24 rounded-lg border border-[var(--card-border)] bg-transparent px-2.5 py-1.5 text-[14px] tabular-nums outline-none focus:border-stone-500"
                    data-testid="ads-rate-input"
                />
                <span className="text-[13px] text-muted">{t("common.iqd")}</span>
                {changed && (
                    <button type="submit" disabled={rate.isPending} className={cn(BUTTON_DARK, "px-3 py-1.5 text-[12.5px]")}>
                        {t("adsPage.account.rate.save")}
                    </button>
                )}
                {rate.isSuccess && !changed && (
                    <span className="flex items-center gap-1 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
                        <Check className="size-3.5" aria-hidden="true" />
                        {t("adsPage.account.rate.saved")}
                    </span>
                )}
            </form>
            <p className={cn("mt-1.5 text-left text-[12px] leading-relaxed", valid ? "text-muted" : "text-rose-600")} dir={dir}>
                {valid ? (rate.isError ? readable(rate.error.message) : t("adsPage.account.rate.help")) : t("adsPage.account.rate.invalid")}
            </p>
        </div>
    );
}

/** What the link reads and what it never does: said wherever the merchant decides to link. */
export function AdsTrust({ className }: { className?: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className={cn("grid gap-5", className)} data-testid="ads-trust">
            <div>
                <div className="flex items-center gap-2 text-[13.5px] font-semibold" dir={dir}>
                    <Eye className="size-4 text-muted" aria-hidden="true" />
                    {t("adsPage.trust.reads")}
                </div>
                <ul className="mt-2.5 space-y-2">
                    {(["1", "2"] as const).map((k) => (
                        <li key={k} className="flex items-start gap-2 text-left text-[13px] text-muted" dir={dir}>
                            <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                            {t(`adsPage.trust.reads.${k}`)}
                        </li>
                    ))}
                </ul>
            </div>
            <div>
                <div className="flex items-center gap-2 text-[13.5px] font-semibold" dir={dir}>
                    <ShieldCheck className="size-4 text-muted" aria-hidden="true" />
                    {t("adsPage.trust.never")}
                </div>
                <ul className="mt-2.5 space-y-2">
                    {(["1", "2", "3"] as const).map((k) => (
                        <li key={k} className="flex items-start gap-2 text-left text-[13px] text-muted" dir={dir}>
                            <X className="mt-0.5 size-3.5 shrink-0 text-rose-500" aria-hidden="true" />
                            {t(`adsPage.trust.never.${k}`)}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
