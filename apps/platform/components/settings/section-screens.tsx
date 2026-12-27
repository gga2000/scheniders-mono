"use client";

import type { ComponentType } from "react";
import { useLanguage } from "@/hooks/use-language";
import { SettingsOverview } from "@/components/settings/settings-overview";
import { BusinessSettings } from "@/components/settings/business-settings";
import { BillingSettings } from "@/components/settings/billing-settings";
import { OrderReasonsManager } from "@/components/settings/order-reasons-manager";
import { WhatsAppMessagesSettings } from "@/components/settings/whatsapp-messages-settings";
import { DeliveryFeesSummary } from "@/components/settings/delivery-fees-summary";
import { CustomerBlacklist } from "@/components/settings/customer-blacklist";
import { WaseetSettingsPanel } from "@/components/settings/waseet-settings";
import { WaseetGate } from "@/components/waseet/waseet-gate";
import { PrintingSettings } from "@/components/settings/printing-settings";
import { TeamAccessSettings } from "@/components/settings/team-access-settings";
import { StaffAlertsSettings } from "@/components/settings/staff-alerts-settings";
import { PlanGate } from "@/components/plans/plan-gate";
import { AccountSettings } from "@/components/settings/account-settings";
import { VaultSettings } from "@/components/settings/vault-settings";
import type { SettingsSectionId } from "@/lib/settings-sections";

function OrderReasonsSection() {
    const { t } = useLanguage();
    return (
        <div className="space-y-4" data-setting="order-reasons">
            <div>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">{t("settings.orders.reasons")}</h2>
                <p className="text-sm text-muted-foreground"><bdi>{t("settings.reasons.subtitle")}</bdi></p>
            </div>
            <div className="pastel-card p-4">
                <OrderReasonsManager />
            </div>
        </div>
    );
}

function WaseetSection() {
    const { t } = useLanguage();
    return (
        <div className="space-y-4" data-setting="waseet">
            <div>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">{t("settings.nav.waseet")}</h2>
                <p className="text-sm text-muted-foreground"><bdi>{t("settings.waseet.subtitle")}</bdi></p>
            </div>
            {/* A store not switched on for the account sees why, not buttons every call refuses. */}
            <WaseetGate>
                <WaseetSettingsPanel />
            </WaseetGate>
        </div>
    );
}

function BlacklistSection() {
    return (
        <div data-setting="blacklist">
            <CustomerBlacklist />
        </div>
    );
}

/** Staff alerts are a Team tool (bots.staff): Start sees the locked card; its saved numbers stay. */
function StaffAlertsSection() {
    return (
        <PlanGate feature="bots.staff">
            <StaffAlertsSettings />
        </PlanGate>
    );
}

/** One screen per section; lib/settings-sections.ts holds the list and its groups. */
export const SECTION_SCREENS: Record<SettingsSectionId, ComponentType> = {
    overview: SettingsOverview,
    business: BusinessSettings,
    billing: BillingSettings,
    vault: VaultSettings,
    "order-reasons": OrderReasonsSection,
    messages: WhatsAppMessagesSettings,
    "delivery-fees": DeliveryFeesSummary,
    blacklist: BlacklistSection,
    waseet: WaseetSection,
    label: PrintingSettings,
    team: TeamAccessSettings,
    "staff-alerts": StaffAlertsSection,
    account: AccountSettings,
};
