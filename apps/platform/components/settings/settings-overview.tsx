"use client";

import Link from "next/link";
import { AlertTriangle, Check, ChevronRight, CircleCheck, type LucideIcon } from "lucide-react";
import { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
import { useLanguage } from "@/hooks/use-language";
import { useSettingsAttention } from "@/hooks/use-settings-attention";
import { useAttentionWords, useSettingsStatus } from "@/hooks/use-settings-status";
import { settingsHref, type SettingsSectionId } from "@/lib/settings-sections";
import type { SettingsAttentionItem } from "@/lib/settings-attention";
import { cn } from "@/lib/utils";

/**
 * Settings › Overview: what needs the shop now (each with the button that
 * fixes it), then the shop's real values, one row per section worth checking.
 */
export function SettingsOverview() {
    const { t } = useLanguage();
    const attention = useSettingsAttention();
    const status = useSettingsStatus(attention);

    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">{t("settings.nav.overview")}</h2>
                <p className="text-sm text-muted-foreground">{t("settings.overview.subtitle")}</p>
            </div>

            <section className="pastel-card p-2" aria-labelledby="settings-attention">
                <h3 id="settings-attention" className="flex items-center gap-2 px-4 pb-1 pt-3 text-sm font-semibold text-foreground">
                    {t("settings.overview.attention")}
                    {attention.length > 0 && (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">
                            {attention.length}
                        </span>
                    )}
                </h3>
                {attention.length === 0 ? (
                    <p className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                        <CircleCheck className="h-4 w-4 text-green-700" />
                        <bdi>{t("settings.overview.allGood")}</bdi>
                    </p>
                ) : (
                    <div className="divide-y divide-(--card-border)">
                        {attention.map((item) => <AttentionRow key={item.kind} item={item} />)}
                    </div>
                )}
            </section>

            <section className="pastel-card p-2" aria-labelledby="settings-today">
                <h3 id="settings-today" className="px-4 pb-1 pt-3 text-sm font-semibold text-foreground">
                    {t("settings.overview.today")}
                </h3>
                <div className="divide-y divide-(--card-border)">
                <StatusRow section="business" title={t("settings.nav.storeInfo")} {...status.business} />
                <StatusRow section="billing" title={t("settings.nav.subscription")} {...status.billing} />
                <StatusRow section="waseet" title={t("settings.nav.waseet")} {...status.waseet} />
                <StatusRow section="team" title={t("settings.nav.teamAccess")} {...status.team} />
                <StatusRow section="delivery-fees" title={t("settings.orders.fees")} {...status["delivery-fees"]} />
                <StatusRow section="messages" focus="reminder" title={t("settings.orders.reminder")} {...status.messages} />
                <StatusRow section="label" title={t("settings.print.label")} {...status.label} />
                </div>
            </section>
        </div>
    );
}

function AttentionRow({ item }: { item: SettingsAttentionItem }) {
    const { title, detail, action, href } = useAttentionWords()(item);
    return (
        <div className="flex items-center gap-3 rounded-xl px-4 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-(--pastel-yellow)">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{title}</p>
                <p className="text-xs text-muted-foreground"><bdi>{detail}</bdi></p>
            </div>
            <Link
                href={href}
                className="inline-flex h-8 shrink-0 items-center rounded-lg bg-(--ink) px-3 text-xs font-semibold text-white hover:opacity-90"
            >
                {action}
            </Link>
        </div>
    );
}

function StatusRow({
    section,
    focus,
    title,
    value,
    ok = false,
}: {
    section: SettingsSectionId;
    focus?: string;
    title: string;
    /** null while loading. */
    value: string | null;
    /** A check only where a rule backs it; other rows show their section's icon. */
    ok?: boolean;
}) {
    const Icon: LucideIcon = ok ? Check : SETTINGS_SECTION_ICONS[section];
    return (
        <Link
            href={settingsHref(section, focus)}
            className="group flex items-center gap-3 rounded-xl px-4 py-3 transition-colors hover:bg-(--background-soft)"
        >
            <span
                className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    ok ? "bg-(--pastel-green)" : "bg-(--background)",
                )}
            >
                <Icon className={cn("h-4 w-4", ok ? "text-green-700" : "text-muted-foreground")} />
            </span>
            <span className="w-40 shrink-0 text-sm font-semibold text-foreground">{title}</span>
            {value === null ? (
                <span className="h-3 w-48 animate-pulse rounded bg-(--background)" />
            ) : (
                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground"><bdi>{value}</bdi></span>
            )}
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
        </Link>
    );
}
