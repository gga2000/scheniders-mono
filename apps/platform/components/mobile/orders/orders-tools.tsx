"use client";

import { AlertTriangle, Boxes, CalendarClock, Check, ChevronLeft, ChevronRight, Copy, Download, Loader2, MapPin, Megaphone, Package, ShieldAlert, Truck } from "lucide-react";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { ChannelGlyph } from "@/components/orders/ad-channel-badge";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useAutoSendSettings } from "@/hooks/use-auto-send";
import { useAutoSendStatus } from "@/hooks/use-auto-send-status";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useStuckInTransit } from "@/hooks/use-stuck-in-transit";
import { CHANNEL_GLYPH_COLOR } from "@/lib/ad-attribution";
import { PERMISSIONS } from "@/lib/permissions";
import { useOrderStore } from "@/store/use-order-store";
import { useUpgradeStore } from "@/store/use-upgrade-store";

const AutoSendPanel = dynamic(() => import("@/components/orders/auto-send/auto-send-panel").then((m) => m.AutoSendPanel), {
    ssr: false,
    loading: () => <Loader2 className="mx-auto my-16 h-6 w-6 animate-spin text-[var(--foreground-muted)]" />,
});

/** A list or a panel one of the rows opens over the tools. */
type Inner = "city" | "product" | "channel" | "autoSend";

interface OrdersToolsProps {
    open: boolean;
    onClose: () => void;
    /** Orders whose day has come and risky orders in the list; null while the number would not be the length of the list the row opens. */
    dueTodayCount: number | null;
    riskCount: number | null;
    onStockToday: () => void;
    onExport: () => void;
}

/** The phone's order tools: what to narrow the list to, then the day's stock, the file and the automatic WhatsApp. */
export function OrdersTools({ open, onClose, ...tools }: OrdersToolsProps) {
    const { t } = useLanguage();
    const [inner, setInner] = useState<Inner | null>(null);
    const done = () => {
        setInner(null);
        onClose();
    };
    return (
        <>
            <PhoneActionSheet open={open} onClose={onClose} title={t("phone.orders.tools")} data-testid="phone-orders-tools">
                <ToolRows {...tools} onOpen={setInner} onDone={done} />
            </PhoneActionSheet>
            <PhoneActionSheet
                open={open && inner !== null}
                onClose={() => setInner(null)}
                title={t(inner === "city" ? "orders.filter.city" : inner === "product" ? "orders.filter.product" : inner === "channel" ? "orders.toolbar.channels" : "orders.bot.title")}
                data-testid="phone-orders-tools-inner"
            >
                {inner === "autoSend" ? (
                    <div className="-mx-4"><AutoSendPanel open onNavigate={done} /></div>
                ) : (
                    inner && <FilterChoices of={inner} onDone={done} />
                )}
            </PhoneActionSheet>
        </>
    );
}

/** A number, a tick for the choice that is on, or the plan's lock, at the far end of a row. */
function RowEnd({ count = null, on, locked = false, opens = false }: { count?: number | null; on: boolean; locked?: boolean; opens?: boolean }) {
    const { language } = useLanguage();
    const Forward = language === "ar" ? ChevronLeft : ChevronRight;
    return (
        <span className="flex shrink-0 items-center gap-2 pe-1.5 text-[15px] font-bold tabular-nums text-[var(--foreground-muted)]">
            {count !== null && count > 0 && count}
            {on && !opens && <Check className="h-5 w-5 text-foreground" aria-hidden="true" />}
            {locked && <PlanTabLock feature="orders.filters" className="size-6" />}
            {opens && !locked && <Forward className="h-5 w-5" aria-hidden="true" />}
        </span>
    );
}

function Heading({ children }: { children: ReactNode }) {
    return <h3 className="px-2.5 pb-1 pt-4 text-[14px] font-bold text-[var(--foreground-muted)] first:pt-0">{children}</h3>;
}

function ToolRows({ dueTodayCount, riskCount, onStockToday, onExport, onOpen, onDone }: Omit<OrdersToolsProps, "open" | "onClose"> & { onOpen: (inner: Inner) => void; onDone: () => void }) {
    const { t } = useLanguage();
    const { filters, setFilters, adChannelSummary } = useOrdersContext();
    const { can } = usePermission();
    const dueToday = useOrderStore((state) => state.filterDueToday);
    const duplicatesOnly = useOrderStore((state) => state.filterDuplicatesOnly);
    const stuckOnly = useOrderStore((state) => state.filterStuckTransit);
    const { stuckIds } = useStuckInTransit();
    const autoSend = useAutoSendSettings();
    const autoSendStatus = useAutoSendStatus();

    // The computer's rule (sticky-filter-bar.tsx): these are Team's tools; one that is already on can still be switched off.
    const locked = !usePlanFeature("orders.filters").allowed;
    const showUpgrade = useUpgradeStore((state) => state.show);
    const teamFilter = (on: boolean, run: () => void) => () => {
        if (locked && !on) {
            onDone();
            showUpgrade("orders.filters");
        } else {
            run();
        }
    };
    const pick = (change: () => void) => () => {
        change();
        onDone();
    };
    const store = useOrderStore.getState();

    const autoSendOn = autoSend.settings?.enabled ?? false;
    const autoSendStuck = autoSendOn && Boolean(autoSendStatus.data?.problem);

    return (
        <>
            <Heading>{t("phone.orders.tools.show")}</Heading>
            <PhoneActionRow
                icon={<CalendarClock />}
                label={t("orders.filter.dueToday")}
                selected={dueToday}
                trailing={<RowEnd count={dueTodayCount} on={dueToday} />}
                onClick={pick(() => store.setFilterDueToday(!dueToday))}
            />
            {(stuckIds.length > 0 || stuckOnly) && (
                <PhoneActionRow
                    icon={<Truck />}
                    label={t("orders.filter.stuckTransit")}
                    selected={stuckOnly}
                    trailing={<RowEnd count={stuckIds.length} on={stuckOnly} />}
                    onClick={pick(() => {
                        // Every day: a parcel that is stuck left long before the days on screen.
                        if (!stuckOnly) {
                            setFilters((prev) => ({ ...prev, status: "in_transit", dateFrom: undefined, dateTo: undefined }));
                            store.setDatePreset(null);
                        }
                        store.setFilterStuckTransit(!stuckOnly);
                    })}
                />
            )}
            <PhoneActionRow
                icon={<ShieldAlert />}
                label={t("orders.filter.risk")}
                selected={Boolean(filters.riskLevel)}
                trailing={<RowEnd count={riskCount} on={Boolean(filters.riskLevel)} locked={locked} />}
                // On: every status, within the days already picked, so the number beside it is the list it opens.
                onClick={teamFilter(Boolean(filters.riskLevel), pick(() => setFilters((prev) => (prev.riskLevel ? { ...prev, riskLevel: undefined } : { ...prev, riskLevel: "flagged", status: "all" }))))}
            />
            <PhoneActionRow
                icon={<Copy />}
                label={t("orders.filter.duplicates")}
                selected={duplicatesOnly}
                trailing={<RowEnd on={duplicatesOnly} locked={locked} />}
                onClick={teamFilter(duplicatesOnly, pick(() => store.setFilterDuplicatesOnly(!duplicatesOnly)))}
            />
            <PhoneActionRow
                icon={<MapPin />}
                label={t("orders.filter.city")}
                hint={filters.city}
                selected={Boolean(filters.city)}
                trailing={<RowEnd on={Boolean(filters.city)} locked={locked} opens />}
                onClick={teamFilter(Boolean(filters.city), () => onOpen("city"))}
            />
            <PhoneActionRow
                icon={<Package />}
                label={t("orders.filter.product")}
                hint={filters.product}
                selected={Boolean(filters.product)}
                trailing={<RowEnd on={Boolean(filters.product)} locked={locked} opens />}
                onClick={teamFilter(Boolean(filters.product), () => onOpen("product"))}
            />
            {(adChannelSummary.stats.length > 0 || filters.adChannel) && (
                <PhoneActionRow
                    icon={<Megaphone />}
                    label={t("orders.toolbar.channels")}
                    hint={adChannelSummary.stats.find((stat) => stat.channel === filters.adChannel)?.label}
                    selected={Boolean(filters.adChannel)}
                    trailing={<RowEnd on={Boolean(filters.adChannel)} opens />}
                    onClick={() => onOpen("channel")}
                />
            )}

            <Heading>{t("phone.orders.tools.more")}</Heading>
            <PhoneActionRow icon={<Boxes />} label={t("orders.stockToday.title")} trailing={<RowEnd on={false} opens />} onClick={pick(onStockToday)} />
            <PhoneActionRow
                icon={autoSendStuck ? <AlertTriangle /> : <WhatsAppGlyph fill="currentColor" />}
                tile={autoSendStuck ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : autoSendOn ? "bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-400" : undefined}
                label={t("orders.bot.title")}
                hint={autoSend.settings ? t(autoSendStuck ? "orders.bot.state.stuck" : autoSendOn ? "orders.bot.state.on" : "orders.bot.state.off") : undefined}
                trailing={<RowEnd on={false} opens />}
                onClick={() => onOpen("autoSend")}
            />
            {can(PERMISSIONS.EXPORT_DATA) && (
                <PhoneActionRow icon={<Download />} label={t("phone.orders.tools.export")} hint={t("phone.orders.tools.exportHint")} onClick={pick(onExport)} />
            )}
        </>
    );
}

/** One choice out of the cities, the products or the ad channels the list holds. */
function FilterChoices({ of, onDone }: { of: Exclude<Inner, "autoSend">; onDone: () => void }) {
    const { t } = useLanguage();
    const { filters, setFilters, availableCities, availableProductsInView, adChannelSummary } = useOrdersContext();
    const choices: { value: string; label: string; count: number | null; icon?: ReactNode }[] =
        of === "city" ? availableCities.map((city) => ({ value: city, label: city, count: null }))
            : of === "product" ? availableProductsInView.map((product) => ({ value: product.name, label: product.name, count: product.count }))
                : adChannelSummary.stats.map((stat) => ({
                    value: stat.channel,
                    label: stat.label,
                    count: stat.orders,
                    icon: <ChannelGlyph channel={stat.channel} className={CHANNEL_GLYPH_COLOR[stat.channel]} />,
                }));
    const field = of === "channel" ? "adChannel" : of;
    const picked = filters[field];
    const choose = (value: string | undefined) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        onDone();
    };
    return (
        <>
            <PhoneActionRow
                label={t(of === "city" ? "orders.filter.allCities" : of === "product" ? "orders.filter.allProducts" : "phone.orders.tools.allChannels")}
                selected={!picked}
                trailing={<RowEnd on={!picked} />}
                onClick={() => choose(undefined)}
            />
            {choices.map((choice) => (
                <PhoneActionRow
                    key={choice.value}
                    icon={choice.icon}
                    label={choice.label}
                    selected={picked === choice.value}
                    trailing={<RowEnd count={choice.count} on={picked === choice.value} />}
                    onClick={() => choose(choice.value)}
                />
            ))}
        </>
    );
}
