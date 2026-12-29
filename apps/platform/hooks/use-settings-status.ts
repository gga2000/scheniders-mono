"use client";

import { useQuery } from "@tanstack/react-query";
import { planName } from "@scheniders/shared/plans";
import { useAuth } from "@/components/auth/auth-provider";
import { trialCalendarDaysLeft } from "@/components/settings/billing/billing-format";
import { feesAtAGlance, governorateFees } from "@/components/settings/delivery-fees-summary";
import { useAutoSend } from "@/hooks/use-auto-send";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { useLanguage } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { useReminderSettings } from "@/hooks/use-reminder-settings";
import { useStoreSnapshot } from "@/hooks/use-settings-attention";
import { readSetting, useSettings } from "@/hooks/use-settings";
import { useStoreShipping } from "@/hooks/use-store-shipping";
import { useTenant } from "@/hooks/use-tenant";
import { useWaseetAccess } from "@/hooks/use-waseet-access";
import type { SettingsAttentionItem } from "@/lib/settings-attention";
import { settingsHref } from "@/lib/settings-sections";
import { supabase } from "@/lib/supabase";
import { formatIQD } from "@/lib/utils";

function useActiveMemberCount() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["tenant", tenantId, "member-count"],
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<number> => {
            const { count, error } = await supabase
                .from("tenant_members")
                .select("user_id", { count: "exact", head: true })
                .eq("tenant_id", tenantId!)
                .eq("status", "active");
            if (error) throw error;
            return count ?? 0;
        },
    });
}

const hour = (h: number) => `${String(h === 24 ? 0 : h).padStart(2, "0")}:00`;

/** One section's real values in a line. `value` is null while they load; `ok` only where a rule backs the check. */
export interface SettingsStatus {
    value: string | null;
    ok?: boolean;
}

export type SettingsStatusSection = "business" | "billing" | "waseet" | "team" | "delivery-fees" | "messages" | "label";

/** What the shop's settings hold today, a line per section worth checking. */
export function useSettingsStatus(attention: readonly SettingsAttentionItem[]): Record<SettingsStatusSection, SettingsStatus> {
    const { t, language } = useLanguage();
    const { data: tenant } = useTenant();
    const { data: lock } = useBillingLock();
    const { data: snapshot } = useStoreSnapshot();
    const { data: shipping, isSuccess: shippingLoaded, isLoadingError: shippingFailed } = useStoreShipping();
    const { settings, get, loaded: settingsLoaded } = useSettings();
    const { settings: reminder } = useReminderSettings();
    // Reminders only go out while auto-send is on (cron auto-follow-up), so the row reads both.
    const autoSend = useAutoSend();
    const { data: memberCount } = useActiveMemberCount();
    // A store not switched on for Al-Waseet hears that, not "auto sync off" (C8).
    const waseet = useWaseetAccess();

    const sep = " · ";

    const storeLine = snapshot
        ? [
              snapshot.logoUrl ? t("settings.overview.store.logoYes") : t("settings.overview.store.logoNo"),
              snapshot.whatsappNumber
                  ? t("settings.overview.store.whatsapp", { number: snapshot.whatsappNumber })
                  : t("settings.overview.store.whatsappNone"),
              snapshot.city,
          ].filter(Boolean).join(sep)
        : null;

    const days = tenant?.status === "trial" ? trialCalendarDaysLeft(tenant.trial_ends_at) : null;
    const planLine = tenant
        ? [
              t("settings.biz.planName", { plan: planName(tenant.plan, language) }),
              days !== null ? t("settings.biz.trialLeft", { count: Math.max(0, days) }) : t(`settings.biz.status.${tenant.status}`, tenant.status),
              lock?.balance_iqd == null
                  ? null
                  : lock.balance_iqd < 0
                    // Below zero is money owed (money desk n3), said as plainly as on Billing.
                    ? t("billing.debt.title", { amount: formatIQD(-lock.balance_iqd) })
                    : t("settings.overview.balance", { amount: formatIQD(lock.balance_iqd) }),
          ].filter(Boolean).join(sep)
        : null;
    const owes = (lock?.balance_iqd ?? 0) < 0;
    const planOk = !!tenant && !!lock && !lock.locked && !owes && !attention.some((a) => a.kind === "wallet");

    let feesLine: string | null = null;
    if (shippingFailed) {
        // Never the platform's default fees in place of the shop's own; the row opens the fees page, which has the retry.
        feesLine = t("common.loadFailedTitle");
    } else if (shippingLoaded) {
        const glance = feesAtAGlance(governorateFees(shipping ?? null));
        const fee = (iqd: number) => (iqd === 0 ? t("settings.fees.free") : formatIQD(iqd));
        if (glance.otherMin === glance.otherMax && glance.otherMin === glance.baghdad) {
            feesLine = glance.baghdad === 0
                ? t("settings.overview.fees.allFree")
                : t("settings.overview.fees.same", { fee: formatIQD(glance.baghdad) });
        } else {
            const others = glance.otherMin === glance.otherMax
                ? fee(glance.otherMin)
                : t("settings.overview.fees.range", { min: fee(glance.otherMin), max: fee(glance.otherMax) });
            feesLine = t("settings.overview.fees.split", { baghdad: fee(glance.baghdad), others });
        }
    }

    const print = readSetting(settings, "print_settings");
    const labelLine = settingsLoaded
        ? [
              print.fragile_warning ? t("settings.overview.label.fragileOn") : t("settings.overview.label.fragileOff"),
              print.no_open_warning ? t("settings.overview.label.noOpenOn") : t("settings.overview.label.noOpenOff"),
          ].join(sep)
        : null;

    return {
        business: { value: storeLine, ok: !!snapshot?.whatsappNumber },
        billing: { value: planLine, ok: planOk },
        waseet: {
            value: waseet.data && !waseet.data.enabled
                ? t("settings.overview.waseet.notEnabled")
                : settingsLoaded && !waseet.isPending
                    ? get("waseet_sync_enabled") === true ? t("settings.overview.waseet.syncOn") : t("settings.overview.waseet.syncOff")
                    : null,
        },
        team: { value: memberCount === undefined ? null : t("settings.overview.team.count", { count: memberCount }) },
        "delivery-fees": { value: feesLine },
        messages: {
            value: reminder && !autoSend.isLoading
                ? !reminder.enabled
                    ? t("settings.overview.reminder.off")
                    : autoSend.enabled
                        ? t("settings.overview.reminder.on", { start: hour(reminder.window.start_hour), end: hour(reminder.window.end_hour) })
                        : t("settings.overview.reminder.autoSendOff")
                : null,
        },
        label: { value: labelLine },
    };
}

/** What an item that needs the shop says, and the link that fixes it. */
export function useAttentionWords(): (item: SettingsAttentionItem) => { title: string; detail: string; action: string; href: string } {
    const { t } = useLanguage();
    // Google Play's copy of the app: the wallet as it stands, no top-up (hooks/use-play-app.ts).
    const playApp = usePlayApp();
    return (item) => {
        switch (item.kind) {
            case "wallet":
                return {
                    title: t("billing.wallet.title"),
                    detail: item.runway.kind === "empty"
                        ? t(playApp ? "billing.runway.empty" : "settings.overview.wallet.empty")
                        : t("settings.overview.wallet.low", { amount: formatIQD(item.balanceIqd), count: item.runway.days }),
                    action: t(playApp ? "androidApp.play.open" : "settings.overview.wallet.action"),
                    href: playApp ? settingsHref("billing", "wallet") : settingsHref("billing", "wallet", { pay: "1" }),
                };
            case "staff-alerts":
                return {
                    title: t("settings.nav.staffAlerts"),
                    detail: t("settings.overview.staff.desc"),
                    action: t("settings.overview.staff.action"),
                    href: settingsHref("staff-alerts", "staff-alerts"),
                };
            case "whatsapp":
                return {
                    title: t("settings.biz.whatsapp"),
                    detail: t("settings.overview.whatsapp.desc"),
                    action: t("settings.overview.whatsapp.action"),
                    href: settingsHref("business", "store-whatsapp"),
                };
        }
    };
}
