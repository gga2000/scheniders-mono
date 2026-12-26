"use client";

import Link from "next/link";
import { Bell, CheckCheck, ChevronLeft, ChevronRight, Loader2, Lock, Percent, Truck } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { toast } from "@/hooks/use-toast";
import { useAutoSendSettings } from "@/hooks/use-auto-send";
import { useAutoSendStats, useAutoSendStatus } from "@/hooks/use-auto-send-status";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { usePrimeFailedNotice } from "@/hooks/use-prime-failed-notice";
import {
    DISCOUNT_DELAY_CHOICES,
    DISCOUNT_PERCENT_CHOICES,
    REMINDER_DELAY_CHOICES,
    type AutoSendSettings,
} from "@/lib/auto-send-settings";
import type { AutoSendStats } from "@/lib/auto-send-health";
import { formatShortDate, formatTime } from "@/lib/order-format-utils";
import { baghdadDayOffset } from "@/lib/orders/whatsapp-steps";
import { isAdminRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanBadge } from "@/components/plans/plan-badge";
import { AutoSendHours } from "./auto-send-hours";
import { AutoSendProblemBox } from "./auto-send-problem";
import { BotChoice } from "./bot-choice";
import { BotRow } from "./bot-row";
import { BotSwitch } from "./bot-switch";
import { WhatsAppGlyph } from "./whatsapp-glyph";

/**
 * The orders-page WhatsApp bot panel (Ali 12-07, concept A): opens under the
 * tools-bar WhatsApp button. The main switch and whether messages really go
 * out; then each automatic message with its own switch, its time and what it
 * did in the last 30 days; then the hours the follow-ups may go out in. Every
 * pick saves at once. Staff see it all; only the owner changes it (the server
 * refuses anyone else).
 */
export function AutoSendPanel({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { role } = useAuth();
    const { settings, isLoading, isError, refetch, patch } = useAutoSendSettings();

    if (!settings) {
        return (
            <div dir={dir} className="flex min-h-[120px] flex-col items-center justify-center gap-2 p-6 text-[13px] text-muted-foreground">
                {isLoading || !isError ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-label={t("common.loading")} />
                ) : (
                    <>
                        <span>{t("orders.bot.readFailed")}</span>
                        <button type="button" onClick={() => void refetch()} className="font-bold text-foreground underline-offset-2 hover:underline">
                            {t("orders.bot.retry")}
                        </button>
                    </>
                )}
            </div>
        );
    }

    return <PanelBody settings={settings} canEdit={isAdminRole(role)} open={open} patch={patch} onNavigate={onNavigate} />;
}

function PanelBody({
    settings,
    canEdit,
    open,
    patch,
    onNavigate,
}: {
    settings: AutoSendSettings;
    canEdit: boolean;
    open: boolean;
    patch: ReturnType<typeof useAutoSendSettings>["patch"];
    onNavigate: () => void;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const status = useAutoSendStatus();
    const stats = useAutoSendStats(open);
    const prime = usePrimeConnection();
    const failedNotice = usePrimeFailedNotice();
    // On Start the bot is locked (plan switch whatsapp.auto): the switch shows
    // off, and the line under the header opens the upgrade panel.
    const plan = usePlanFeature("whatsapp.auto");
    const showUpgrade = useUpgradeStore((s) => s.show);

    const on = settings.enabled;
    const problem = on ? (status.data?.problem ?? null) : null;
    const rowsLocked = !canEdit || !on;
    const hours = (count: number) => t("orders.bot.after", { count });

    const when = (iso: string): string => {
        const at = new Date(iso);
        const time = formatTime(at, language);
        const offset = baghdadDayOffset(at, new Date());
        if (offset === 0) return time;
        if (offset === -1) return t("orders.wa.when.yesterday", { time });
        return t("orders.wa.when.date", { date: formatShortDate(at), time });
    };
    const lastSentAt = status.data?.lastSentAt ?? null;
    const stateLine = !on
        ? t("orders.bot.state.off")
        : problem
          ? t("orders.bot.state.stuck")
          : lastSentAt
            ? t("orders.bot.state.onLast", { when: when(lastSentAt) })
            : t("orders.bot.state.on");

    const statsLine = (key: keyof AutoSendStats, withConfirmed: boolean) => {
        const entry = stats.data?.[key];
        const sent = entry ? entry.sent.toLocaleString("en-US") : "—";
        const confirmed = entry ? entry.confirmed.toLocaleString("en-US") : "—";
        return withConfirmed ? t("orders.bot.stats.confirmed", { sent, confirmed }) : t("orders.bot.stats.sent", { sent });
    };

    const setFailedNotice = (enabled: boolean) => {
        failedNotice.setEnabled(enabled).catch(() => toast({ variant: "error", title: t("orders.autoSend.toggleFailed") }));
    };
    const showFailedRow = prime.connected;
    const Forward = dir === "rtl" ? ChevronLeft : ChevronRight;

    return (
        <div dir={dir} data-testid="auto-send-panel" className="text-foreground">
            <div className="flex items-center gap-3 px-[18px] pb-3.5 pt-4">
                <span
                    className={cn(
                        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl max-md:h-11 max-md:w-11 max-md:rounded-full",
                        on ? "bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-400" : "bg-stone-100 text-stone-500 dark:bg-white/10 dark:text-stone-400",
                    )}
                >
                    <WhatsAppGlyph className="h-5 w-5" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                    {/* On a phone the sheet it opens in carries the title. */}
                    <span className="text-[17px] font-extrabold leading-snug max-md:hidden">{t("orders.bot.title")}</span>
                    <span
                        data-testid="auto-send-state"
                        className={cn(
                            "inline-flex items-center gap-1.5 text-[13px] font-semibold max-md:text-[16px]",
                            !on ? "text-muted-foreground" : problem ? "text-amber-700 dark:text-amber-400" : "text-green-700 dark:text-green-400",
                        )}
                    >
                        <span
                            aria-hidden="true"
                            className={cn("h-[7px] w-[7px] shrink-0 rounded-full", !on ? "bg-stone-400" : problem ? "bg-amber-500" : "bg-green-600")}
                        />
                        <span className="truncate tabular-nums">{stateLine}</span>
                    </span>
                </div>
                <BotSwitch checked={on} onChange={(enabled) => patch({ enabled })} label={t("orders.bot.main")} disabled={!canEdit} />
            </div>

            {!plan.allowed && (
                <button
                    type="button"
                    data-testid="auto-send-plan-locked"
                    onClick={() => showUpgrade("whatsapp.auto")}
                    className="mx-[18px] mb-3 flex w-[calc(100%-36px)] items-center gap-2 rounded-xl bg-(--ink) px-3 py-2.5 text-start text-[12.5px] font-semibold text-(--ink-contrast) transition-colors hover:bg-(--ink-hover) max-md:min-h-13 max-md:text-[15px]"
                >
                    <span className="min-w-0 flex-1">{t("gate.whatsapp.auto.title")}</span>
                    <PlanBadge plan={plan.needs} onInk />
                </button>
            )}

            {problem && <AutoSendProblemBox problem={problem} failedInRow={status.data?.failedInRow ?? 0} onAction={onNavigate} />}

            {!canEdit && (
                <div className="mx-[18px] mb-3 flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-[12.5px] font-semibold text-stone-600 max-md:text-[15px] dark:bg-white/5 dark:text-stone-300">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t("orders.bot.ownerOnly")}
                </div>
            )}

            <div className={cn("border-t border-(--card-border) py-1.5 transition-opacity", !on && "opacity-55")}>
                <BotRow
                    testId="auto-send-row-confirmation"
                    icon={CheckCheck}
                    tone="blue"
                    name={t("orders.bot.confirmation.name")}
                    when={t("orders.bot.confirmation.when")}
                    stats={statsLine("confirmation", true)}
                    checked={settings.confirmation_enabled}
                    onChange={(confirmation_enabled) => patch({ confirmation_enabled })}
                    switchLabel={t("orders.bot.confirmation.name")}
                    disabled={rowsLocked}
                    line
                />
                <BotRow
                    testId="auto-send-row-reminder"
                    icon={Bell}
                    tone="amber"
                    name={t("orders.bot.reminder.name")}
                    chips={
                        <BotChoice
                            value={settings.reminder_delay_hours}
                            options={REMINDER_DELAY_CHOICES}
                            render={hours}
                            label={t("orders.bot.reminder.name")}
                            menuTitle={t("orders.bot.menu.fromOrder")}
                            disabled={rowsLocked || !settings.reminder_enabled}
                            onChange={(reminder_delay_hours) => patch({ reminder_delay_hours })}
                        />
                    }
                    when={t("orders.bot.reminder.when")}
                    note={!settings.confirmation_enabled && settings.reminder_enabled ? t("orders.bot.reminder.afterManual") : null}
                    stats={statsLine("reminder", true)}
                    checked={settings.reminder_enabled}
                    onChange={(reminder_enabled) => patch({ reminder_enabled })}
                    switchLabel={t("orders.bot.reminder.name")}
                    disabled={rowsLocked}
                    line
                />
                <BotRow
                    testId="auto-send-row-discount"
                    icon={Percent}
                    tone="pink"
                    name={t("orders.bot.discount.name")}
                    chips={
                        <>
                            <BotChoice
                                value={settings.default_discount_percent}
                                options={DISCOUNT_PERCENT_CHOICES}
                                render={(pct) => `${pct}%`}
                                label={t("orders.bot.menu.percent")}
                                menuTitle={t("orders.bot.menu.percent")}
                                disabled={rowsLocked || !settings.discount_enabled}
                                onChange={(default_discount_percent) => patch({ default_discount_percent })}
                            />
                            <BotChoice
                                value={settings.discount_delay_hours}
                                options={DISCOUNT_DELAY_CHOICES}
                                render={hours}
                                label={t("orders.bot.discount.name")}
                                menuTitle={t("orders.bot.menu.fromReminder")}
                                disabled={rowsLocked || !settings.discount_enabled}
                                onChange={(discount_delay_hours) => patch({ discount_delay_hours })}
                            />
                        </>
                    }
                    when={
                        settings.reminder_enabled
                            ? t("orders.bot.discount.when")
                            : t("orders.bot.discount.noReminder", { count: settings.reminder_delay_hours + settings.discount_delay_hours })
                    }
                    stats={statsLine("discount", true)}
                    checked={settings.discount_enabled}
                    onChange={(discount_enabled) => patch({ discount_enabled })}
                    switchLabel={t("orders.bot.discount.name")}
                    disabled={rowsLocked}
                    line={showFailedRow}
                />
                {showFailedRow && (
                    <BotRow
                        testId="auto-send-row-delivery-failed"
                        icon={Truck}
                        tone="slate"
                        name={t("orders.bot.failed.name")}
                        when={t("orders.bot.failed.when")}
                        stats={statsLine("delivery_failed", false)}
                        checked={failedNotice.enabled}
                        onChange={setFailedNotice}
                        switchLabel={t("orders.bot.failed.name")}
                        disabled={rowsLocked || !failedNotice.loaded || failedNotice.saving}
                        line={false}
                    />
                )}
                <p className="px-[18px] pb-1.5 pt-0.5 text-[12px] text-muted-foreground max-md:text-[14px]">{t("orders.bot.timingNote")}</p>
            </div>

            <AutoSendHours window={settings.reminder_window} onChange={(reminder_window) => patch({ reminder_window })} disabled={rowsLocked} />

            <Link
                href="/settings?section=messages"
                onClick={onNavigate}
                className="flex items-center justify-between border-t border-(--card-border) px-[18px] py-3 text-[13.5px] font-bold text-foreground hover:bg-stone-50 max-md:min-h-14 max-md:text-[16px] dark:hover:bg-white/5"
            >
                {t("orders.bot.settingsLink")}
                <Forward className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </Link>
        </div>
    );
}
