"use client";

import { QuietLink } from "@/components/layout/quiet-link";
import { ArrowUpRight, MapPin, PackageX, PhoneMissed, PhoneOff, Tag, type LucideIcon } from "lucide-react";
import { formatWhole } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { AttentionFlagMetrics } from "@/lib/analytics/reports-calculations";

interface ReportsAlertsProps {
    flags: AttentionFlagMetrics[];
    noResponse: number;
    /** Opens Orders on one status for the report's days. */
    ordersHref: (status: string) => string;
}

interface Alert {
    key: string;
    icon: LucideIcon;
    text: string;
    href: string;
    action: string;
}

const FLAG_ICONS: Record<string, LucideIcon> = {
    missing_phone: PhoneOff,
    missing_product: PackageX,
    invalid_address: MapPin,
    price_issues: Tag,
};

const BANNER =
    "flex w-full items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-amber-900 transition-colors hover:bg-amber-500/15 dark:text-amber-100";

/**
 * What needs the merchant's hands before reading the numbers, as the slim amber
 * strips Finances uses: orders with a problem to fix (no phone, no product, a
 * bad address, a changed price) and the orders nobody answered, which are worth
 * a second call. Nothing shows when none applies.
 */
export function ReportsAlerts({ flags, noResponse, ordersHref }: ReportsAlertsProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const alerts: Alert[] = flags.map((flag) => ({
        key: flag.flagType,
        icon: FLAG_ICONS[flag.flagType] ?? Tag,
        text: t(`reports.alert.${flag.flagType}`, { n: formatWhole(flag.count), count: flag.count }),
        href: "/orders?attention=true",
        action: t("reports.alert.open"),
    }));
    if (noResponse > 0) {
        alerts.push({
            key: "no_response",
            icon: PhoneMissed,
            text: t("reports.alert.noResponse", { n: formatWhole(noResponse), count: noResponse }),
            href: ordersHref("no_response"),
            action: t("reports.alert.callAgain"),
        });
    }
    if (alerts.length === 0) return null;

    return (
        // The setup guide's reports stop points here.
        <div className="grid gap-3 lg:grid-cols-2" data-testid="reports-alerts" data-guide="attention-flags">
            {alerts.map(({ key, icon: Icon, text, href, action }) => (
                <QuietLink key={key} href={href} className={BANNER} data-alert={key}>
                    <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left text-[13.5px] font-medium leading-relaxed" dir={dir}>{text}</span>
                    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[13px] font-semibold underline underline-offset-4">
                        {action}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </span>
                </QuietLink>
            ))}
        </div>
    );
}
