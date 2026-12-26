"use client";

import { useLineAmount } from "@/hooks/use-line-amount";
import { Fragment, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { ExternalLink, Ban, ShieldAlert } from "lucide-react";
import type { Order, OrderItem } from "@/types/order";
import type { ReturnDestination, ReturnItemDestination } from "@/lib/returns/process-return";
import { useOrderReasons } from "@/hooks/use-order-reasons";
import { RiskBadge } from "@/components/orders/risk-badge";
import type { RiskLevel } from "@/lib/fraud-detector";
import { DOCK_GOLD, goldStyle } from "@/components/mobile/shell/phone-dock";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { totalPieces } from "@/lib/orders/fold-lines";
import { backCount, missingPieces, returnDestinations } from "@/lib/returns/piece-count";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { useAuth } from "@/components/auth/auth-provider";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import { addToBlacklist } from "@/lib/blacklist";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { ReturnReasonPicker } from "@/components/returns/return-reason-picker";
import { ReturnSerials } from "@/components/serials/return-serials";
import { useOrderSerials } from "@/hooks/use-order-serials";
import { serialsByLine } from "@/lib/serials/serials";

const DESTS: { key: ReturnDestination; label: string }[] = [
    { key: "restock", label: "intake.dest.restock" },
    { key: "open_box", label: "intake.dest.openBox" },
    { key: "write_off", label: "intake.dest.writeOff" },
];

const DEST_STYLE: Record<ReturnDestination, { on: string; off: string }> = {
    restock:   { on: "bg-emerald-500 text-white border-emerald-500", off: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20" },
    open_box:  { on: "bg-sky-500 text-white border-sky-500",         off: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20" },
    write_off: { on: "bg-rose-500 text-white border-rose-500",       off: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100" },
};

/** Up to this many reasons are all shown on a phone; more are searched. */
const FEW_REASONS = 12;

export function ReturnDetailPanel({
    order, isAnomaly, onConfirm, onSkip, isProcessing, defaultReasonLabel, courierReason, primeReturning, onOpenOrder,
}: {
    order: Order;
    isAnomaly: boolean;
    onConfirm: (reasonLabel: string, destinations: ReturnItemDestination[]) => void;
    onSkip: () => void;
    isProcessing: boolean;
    defaultReasonLabel?: string;
    /** Why the courier says it came back (lib/returns/courier-reason): filed as the reason, no ask. */
    courierReason?: string | null;
    /** The courier is bringing the parcel back: its badge says so, not «قيد التوصيل». */
    primeReturning?: boolean;
    onOpenOrder?: (order: Order) => void;
}) {
    const { reasons } = useOrderReasons("reject", { enabledOnly: true });
    const { profile, user, tenantId } = useAuth();
    const { can } = usePermission();
    const { t } = useLanguage();
    const amount = useLineAmount();
    const isMobile = useIsMobile();
    const canBlock = can(PERMISSIONS.BLOCK_CUSTOMERS);
    // The odd-return alert and blocking from this screen are Team's
    // (orders.pro, round 8). Taking the return in stays open on every plan.
    const pro = usePlanFeature("orders.pro").allowed;
    const showUpgrade = useUpgradeStore((s) => s.show);
    const orderStatusLabel = useStatusLabel();
    // The reason someone picked here wins; else the courier's; else the desk's default.
    const [picked, setPicked] = useState<string | null>(null);
    const reasonLabel = picked ?? courierReason ?? defaultReasonLabel ?? "";
    const [orderDest, setOrderDest] = useState<ReturnDestination>("restock");
    const items = useMemo<OrderItem[]>(() => order.items || [], [order]);
    // The numbers its pieces went out with (many-item board, idea 20); most orders have none.
    const { data: serialRows } = useOrderSerials(order);
    const lineSerials = useMemo(() => serialsByLine(items, serialRows ?? []).byLine, [items, serialRows]);
    const [perItem, setPerItem] = useState<Record<number, ReturnDestination>>({});
    const [qrMode, setQrMode] = useState<"order" | "phone">("order");
    const [orderQr, setOrderQr] = useState<string>("");
    const [blacklisted, setBlacklisted] = useState<boolean>(false);
    const [blacklisting, setBlacklisting] = useState<boolean>(false);

    const rawRisk = order.risk_data?.level;
    const riskLevel = (rawRisk === "medium" || rawRisk === "high" || rawRisk === "blocked"
        ? rawRisk : rawRisk === "flagged" ? "high" : "low") as RiskLevel;
    const statusLabel = primeReturning && order.status === "in_transit" ? t("intake.cockpit.returningBadge") : orderStatusLabel(order.status, order.is_return);
    const priorReason = order.status === "rejected" && order.rejection_reason ? order.rejection_reason : null;

    useEffect(() => {
        const payload = (qrMode === "phone" ? order.phone : order.order_id) || order.order_id;
        QRCode.toDataURL(payload, { width: 160, margin: 1 }).then(setOrderQr).catch(() => setOrderQr(""));
    }, [qrMode, order.order_id, order.phone]);

    const reasonOptions = useMemo(() => reasons.map((r) => r.label_ar), [reasons]);

    const destFor = (idx: number): ReturnDestination => perItem[idx] ?? orderDest;
    // Many-item board, idea 15: a parcel of 2+ pieces is counted line by line.
    // Every piece counts as back until the desk lowers it (lib/returns/piece-count.ts).
    const [backCounts, setBackCounts] = useState<Record<number, number>>({});
    const countPieces = totalPieces(items) > 1;
    const missing = missingPieces(items, backCounts);
    const setBack = (idx: number, next: number) =>
        setBackCounts((c) => ({ ...c, [idx]: backCount(items[idx], next) }));

    const handleConfirm = () => {
        if (!reasonLabel) return;
        const destinations: ReturnItemDestination[] = returnDestinations(items, backCounts, destFor);
        onConfirm(reasonLabel, destinations);
    };

    const handleBlacklist = async () => {
        if (!order.phone) return;
        setBlacklisting(true);
        try {
            if (!tenantId) throw new Error("No active store");
            await addToBlacklist({
                tenantId,
                phone: order.phone,
                reason: reasonLabel || t("intake.detail.blacklistReason"),
                addedBy: profile?.display_name || user?.email || null,
            });
        } catch {
            toast.error(t("intake.toast.blacklistFailed"));
            return;
        } finally {
            setBlacklisting(false);
        }
        setBlacklisted(true);
        toast.success(t("intake.detail.blacklistedToast", { phone: order.phone }));
    };

    // One picker. The courier's reason is filed without asking and sits last; with
    // none, the reason is the first thing to answer.
    const reasonRow = (
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">
                {t("intake.detail.reason")}{!reasonLabel && <span className="text-rose-500"> *</span>}
            </span>
            {isMobile && !courierReason && reasonOptions.length <= FEW_REASONS ? (
                <div role="group" aria-label={t("intake.detail.reason")} data-testid="return-reason-chips" className="flex basis-full flex-wrap gap-2">
                    {reasonOptions.map((label) => (
                        <button key={label} type="button" aria-pressed={reasonLabel === label} onClick={() => setPicked(label)}
                            className={cn("min-h-11 rounded-full px-4 text-[16px] font-bold", reasonLabel === label ? "bg-foreground text-background" : "bg-foreground/[0.06] text-foreground")}>
                            {label}
                        </button>
                    ))}
                </div>
            ) : (
                <ReturnReasonPicker value={reasonLabel} onChange={setPicked} options={reasonOptions} courierReason={courierReason} />
            )}
            {courierReason && reasonLabel === courierReason && (
                <span data-testid="return-courier-reason" title={t("intake.detail.courierReasonTip")}
                    className="text-xs font-semibold text-muted">
                    {t("intake.detail.courierReasonFiled")}
                </span>
            )}
        </div>
    );

    const blockButton = (canBlock || blacklisted) && (
        <button type="button" onClick={pro ? handleBlacklist : () => showUpgrade("orders.pro")} disabled={blacklisting || blacklisted || !order.phone}
            className={cn("inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border max-md:self-start max-md:border-0 max-md:px-0",
                blacklisted ? "bg-gray-900 text-white border-gray-900 dark:border-white/20 max-md:px-3" : "border-rose-200 text-rose-600 hover:bg-rose-50 max-md:bg-transparent!")}>
            {blacklisted ? <><Ban className="w-3.5 h-3.5" /> {t("intake.detail.blacklisted")}</> : <><ShieldAlert className="w-3.5 h-3.5" /> {t("intake.detail.blacklist")}<PlanTabLock feature="orders.pro" className="size-4" /></>}
        </button>
    );

    return (
        <div className="bidi-text flex flex-col gap-2.5 max-md:grow max-md:gap-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="font-bold truncate max-md:whitespace-normal max-md:text-[20px] max-md:leading-snug">{t("intake.detail.heading", { id: order.order_id, name: order.customer_name })}</div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wide", primeReturning && order.status === "in_transit" ? getStatusBadgeStyle("rejected") : getStatusBadgeStyle(order.status))}>
                            {statusLabel}
                        </span>
                        <RiskBadge level={riskLevel} customerPhone={order.phone} />
                        {priorReason && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-rose-50 text-rose-600 border border-rose-200" title={t("intake.detail.priorReason")}>
                                {priorReason}
                            </span>
                        )}
                        {order.city && <span className="text-xs text-muted">{order.city}</span>}
                    </div>
                    <div className="text-xs text-muted mt-0.5 truncate">
                        {order.phone}{order.address_details ? ` · ${order.address_details}` : ""}
                    </div>
                    {isAnomaly && pro && (
                        <div className="text-xs text-rose-600 mt-1">{t("intake.detail.anomaly", { status: statusLabel })}</div>
                    )}
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {onOpenOrder && (
                        <button type="button" onClick={() => onOpenOrder(order)}
                            className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground">
                            <ExternalLink className="w-3.5 h-3.5" /> {t("intake.detail.openOrder")}
                        </button>
                    )}
                    {!isMobile && blockButton}
                </div>
            </div>

            <div className="flex gap-4 max-md:grow">
                <div className="flex-1 min-w-0 flex flex-col gap-2.5 max-md:gap-5">
                    {!courierReason && reasonRow}

                    {/* Order-level destination */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm text-muted max-md:basis-full">{t("intake.detail.allItems")}</span>
                        {DESTS.map((d) => (
                            <button key={d.key} type="button" onClick={() => { setOrderDest(d.key); setPerItem({}); }}
                                className={cn("px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors max-md:flex-1",
                                    orderDest === d.key ? DEST_STYLE[d.key].on : DEST_STYLE[d.key].off)}>
                                {t(d.label)}
                            </button>
                        ))}
                    </div>

                    {/* Per-item override */}
                    <div className="flex flex-col gap-1.5">
                        {items.map((it, idx) => {
                            const back = backCount(it, backCounts[idx]);
                            const short = Math.max(0, Math.round(it.quantity)) - back;
                            return (
                            <Fragment key={idx}>
                            <div data-testid="return-line" className={cn("flex items-center justify-between gap-2 border rounded-xl px-3 py-1.5 max-md:flex-wrap max-md:py-3", short > 0 ? "border-rose-300 bg-rose-50/50 dark:border-rose-500/40 dark:bg-rose-500/10" : "border-[var(--card-border)]")}>
                                <span className="flex min-w-0 flex-1 items-center gap-2 max-md:basis-full">
                                    <span className="text-sm truncate">
                                        {it.name}{it.variant_name ? ` · ${it.variant_name}` : ""} {amount.qty(it)}
                                        {!it.product_id && <span className="text-rose-500 text-xs"> {t("intake.detail.notTracked")}</span>}
                                    </span>
                                    {short > 0 && <span data-testid="return-line-missing" className="shrink-0 whitespace-nowrap rounded-md bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{amount.isAmount(it) ? t("intake.pieces.missingAmount", { amount: amount.stepper({ ...it, quantity: short }) }) : t("intake.pieces.missing", { count: short })}</span>}
                                </span>
                                {countPieces && (
                                    <span className="flex items-center gap-1 shrink-0" data-testid="return-line-count">
                                        <span className="text-[11px] font-semibold text-muted">{t("intake.pieces.back")}</span>
                                        <button type="button" onClick={() => setBack(idx, back - 1)} disabled={back === 0}
                                            aria-label={t("intake.pieces.less", { name: it.name })}
                                            className="h-6 w-6 rounded-md border border-[var(--card-border)] text-sm font-bold leading-none disabled:opacity-30">−</button>
                                        <span className="min-w-[2.75rem] whitespace-nowrap text-center text-xs font-extrabold tabular-nums">{amount.isAmount(it) ? `${amount.stepper({ ...it, quantity: back })} / ${amount.stepper(it)}` : t("intake.pieces.of", { back, all: it.quantity })}</span>
                                        <button type="button" onClick={() => setBack(idx, back + 1)} disabled={short === 0}
                                            aria-label={t("intake.pieces.more", { name: it.name })}
                                            className="h-6 w-6 rounded-md border border-[var(--card-border)] text-sm font-bold leading-none disabled:opacity-30">+</button>
                                    </span>
                                )}
                                {/* One line on a phone: the three buttons above already say it. */}
                                <select value={destFor(idx)} disabled={!it.product_id}
                                    onChange={(e) => setPerItem((p) => ({ ...p, [idx]: e.target.value as ReturnDestination }))}
                                    className={cn("text-xs border border-[var(--card-border)] rounded-lg px-2 py-1 bg-white dark:bg-[#2a2926] disabled:opacity-50 shrink-0 ml-2 max-md:ms-auto max-md:me-0 max-md:min-h-11 max-md:text-[16px]", items.length === 1 && "max-md:hidden")}>
                                    {DESTS.map((d) => <option key={d.key} value={d.key}>{t(d.label)}</option>)}
                                </select>
                            </div>
                            {lineSerials[idx].length > 0 && <ReturnSerials serials={lineSerials[idx]} />}
                            </Fragment>
                            );
                        })}
                        {missing > 0 && (
                            <div data-testid="return-missing-total" className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white">
                                {t("intake.pieces.missingTotal", { count: missing })}
                            </div>
                        )}
                    </div>

                    {courierReason && reasonRow}

                    {isMobile && blockButton}

                    <div className="flex items-center justify-end gap-2 pt-1 max-md:sticky max-md:bottom-0 max-md:mt-auto max-md:pb-[env(safe-area-inset-bottom)]">
                        {isAnomaly && <button onClick={onSkip} className="px-3 py-2 rounded-lg text-sm border border-[var(--card-border)]">{t("intake.detail.skip")}</button>}
                        <button onClick={handleConfirm} disabled={isProcessing || !reasonLabel}
                            style={isMobile ? goldStyle : undefined}
                            className={isMobile ? DOCK_GOLD : "px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 shadow-sm hover:from-emerald-600 hover:to-teal-600 hover:-translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-y-0 disabled:from-gray-400 disabled:to-gray-400"}>
                            {isProcessing ? t("intake.detail.saving") : t("intake.detail.confirmNext")}
                        </button>
                    </div>
                </div>

                {/* Delivery-app QR — beside the controls so it's always visible. Not on a phone: it cannot scan its own screen. */}
                {orderQr && (
                    <div className="shrink-0 w-[156px] flex flex-col items-center max-md:hidden gap-1.5 border-l border-[var(--card-border)] pl-4">
                        <span className="text-[10px] text-muted uppercase tracking-wide text-center leading-tight">{t("intake.detail.scanInApp")}</span>
                        <div className="inline-flex rounded-lg border border-[var(--card-border)] overflow-hidden text-[10px] font-semibold">
                            <button type="button" onClick={() => setQrMode("order")}
                                className={qrMode === "order" ? "px-2.5 py-1 bg-[var(--ink)] text-white dark:bg-primary dark:text-primary-foreground" : "px-2.5 py-1 bg-white text-foreground dark:bg-transparent"}>{t("intake.detail.qrOrder")}</button>
                            <button type="button" onClick={() => setQrMode("phone")}
                                className={qrMode === "phone" ? "px-2.5 py-1 bg-[var(--ink)] text-white dark:bg-primary dark:text-primary-foreground" : "px-2.5 py-1 bg-white text-foreground dark:bg-transparent"}>{t("intake.detail.qrPhone")}</button>
                        </div>
                        <Image src={orderQr} alt={`QR ${qrMode === "phone" ? order.phone : order.order_id}`} width={140} height={140} unoptimized className="rounded-lg" />
                        <span className="text-xs font-semibold text-foreground truncate max-w-full">{qrMode === "phone" ? order.phone : `#${order.order_id}`}</span>
                    </div>
                )}
            </div>
        </div>
    );
}
