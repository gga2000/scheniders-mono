"use client";

import { AlertTriangle, ArrowUpRight, KeyRound, Link2, RefreshCw, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import { formatDayNumbers } from "@/lib/orders/date-presets";
import { addDaysToDayKey } from "@/lib/order-window";
import { formatWhole } from "@/components/finances/summary/money";
import type { AdsStopped } from "@/lib/ads-insights";
import type { TokenWarning } from "@/lib/meta-token-warning";
import { BANNER } from "./ads-ui";
import { useErrorText } from "@/hooks/use-error-text";

interface AdsAlertsProps {
    stopped: AdsStopped | null;
    ordersBeforeAndSince: { before: number; since: number } | null;
    linksOld: boolean;
    token: { warning: TokenWarning; expiresAt: string | null } | null;
    syncError: string | null;
    today: string;
    adsManagerHref: string;
    onFixLinks: () => void;
    /** Null for staff who cannot change the link. */
    onReconnect: (() => void) | null;
    onRetrySync: (() => void) | null;
}

interface Alert {
    key: string;
    icon: LucideIcon;
    text: string;
    action: string | null;
    target: { href: string } | { onClick: () => void } | null;
}

const TOKEN_KEY: Record<TokenWarning, string> = {
    invalid: "adsPage.alert.tokenInvalid",
    missingAdsRead: "adsPage.alert.tokenMissingAdsRead",
    expiring: "adsPage.alert.tokenExpiring",
};

/** What is wrong right now, before the numbers: ads off, old links, a token Meta refuses, a failed sync. */
export function AdsAlerts(props: AdsAlertsProps) {
    const { t, language } = useLanguage();
    const readable = useErrorText();
    const dir = useTextDir();
    const alerts: Alert[] = [];

    if (props.token) {
        alerts.push({
            key: "token",
            icon: KeyRound,
            text: t(TOKEN_KEY[props.token.warning], { date: props.token.expiresAt ? formatBaghdadDate(props.token.expiresAt, language) : "" }),
            action: props.onReconnect ? t("adsPage.alert.reconnect") : null,
            target: props.onReconnect ? { onClick: props.onReconnect } : null,
        });
    } else if (props.syncError) {
        alerts.push({
            key: "sync",
            icon: RefreshCw,
            text: t("adsPage.alert.syncFailed", { error: readable(props.syncError) }),
            action: props.onRetrySync ? t("adsPage.alert.retry") : null,
            target: props.onRetrySync ? { onClick: props.onRetrySync } : null,
        });
    }
    if (props.stopped) {
        // The day after the last spend is the first day with none.
        const firstQuiet = addDaysToDayKey(props.stopped.lastSpendDay, 1);
        const date = formatDayNumbers([firstQuiet, firstQuiet], props.today);
        const drop = props.ordersBeforeAndSince;
        alerts.push({
            key: "stopped",
            icon: AlertTriangle,
            text:
                drop && drop.before > drop.since
                    ? t("adsPage.alert.stoppedDrop", { date, before: formatWhole(drop.before), since: formatWhole(drop.since) })
                    : t("adsPage.alert.stopped", { date }),
            action: t("adsPage.adsManager"),
            target: { href: props.adsManagerHref },
        });
    }
    if (props.linksOld) {
        alerts.push({ key: "links", icon: Link2, text: t("adsPage.alert.links"), action: t("adsPage.alert.links.fix"), target: { onClick: props.onFixLinks } });
    }
    if (alerts.length === 0) return null;

    return (
        <div className="grid gap-3 lg:grid-cols-2" data-testid="ads-alerts">
            {alerts.map(({ key, icon: Icon, text, action, target }) => {
                const inside = (
                    <>
                        <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 text-left text-[13.5px] font-medium leading-relaxed" dir={dir}>{text}</span>
                        {action && (
                            <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[13px] font-semibold underline underline-offset-4">
                                {action}
                                <ArrowUpRight className="size-3.5" aria-hidden="true" />
                            </span>
                        )}
                    </>
                );
                if (target && "href" in target) {
                    return (
                        <a key={key} href={target.href} target="_blank" rel="noopener noreferrer" className={BANNER} data-alert={key}>
                            {inside}
                        </a>
                    );
                }
                if (target) {
                    return (
                        <button key={key} type="button" onClick={target.onClick} className={BANNER} data-alert={key}>
                            {inside}
                        </button>
                    );
                }
                return (
                    <div key={key} className={BANNER} data-alert={key}>
                        {inside}
                    </div>
                );
            })}
        </div>
    );
}
