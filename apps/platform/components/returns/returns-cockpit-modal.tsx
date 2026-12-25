"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { X, RotateCcw, Trash2, Layers, ChevronDown, ChevronRight, Smartphone, ExternalLink } from "lucide-react";
import QRCode from "qrcode";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useAuth } from "@/components/auth/auth-provider";
import { useReturnsSession, type ScannedReturn } from "@/hooks/use-returns-session";
import { primeOnFirstGesture } from "@/lib/returns/sounds";
import { useProcessReturn, useUndoReturn } from "@/hooks/use-process-return";
import { ReturnDetailPanel } from "./return-detail-panel";
import { AfterSaleIntakePanel } from "./after-sale-intake-panel";
import { AfterSaleScanPanel } from "./after-sale-scan-panel";
import { useAfterSaleIntake } from "@/hooks/use-after-sale-intake";
import { isOverdue } from "@/lib/after-sale/intake";
import { orderRepository } from "@/lib/repositories/order-repository";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { isAfterSaleRefusal, type ReturnItemDestination } from "@/lib/returns/process-return";
import { courierReturnReason } from "@/lib/returns/courier-reason";
import { useBulkTakeIn, type TakeInResult, type TakeInTarget } from "@/hooks/use-bulk-take-in";
import { primeTrack } from "@/lib/prime/track";
import { extractScannedOrderId } from "@/lib/scan-utils";
import { useOrderReasons } from "@/hooks/use-order-reasons";
import { formatIQD, cn } from "@/lib/utils";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import type { Order } from "@/types/order";
import { useStatusLabel } from "@/hooks/use-status-label";
import { usePrimeQueues } from "@/hooks/use-prime-queues";
import { useOrderStore } from "@/store/use-order-store";
import { PrimeExpectedReturnsPanel } from "./prime-expected-returns-panel";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { ReturnReasonPicker } from "./return-reason-picker";

const DOT: Record<string, string> = {
    needs_action: "#f0b400",
    done: "#3fae6a",
    anomaly: "#b5394a",
    not_found: "#b5394a",
    never_shipped: "#e8870c",
    after_sale: "#7c5cd6",
};

/** What the desk moves on to after one parcel is done. */
const STILL_OPEN: ReadonlySet<string> = new Set(["needs_action", "never_shipped", "after_sale"]);

export function ReturnsCockpitModal({
    open, onClose, onOpenOrder,
}: {
    open: boolean;
    onClose: () => void;
    onOpenOrder?: (order: Order) => void;
}) {
    const { profile, user, tenantId } = useAuth();
    const orderStatusLabel = useStatusLabel();
    const session = useReturnsSession(open);
    // The running «this session» line is Team's (orders.pro, round 8); undo stays open.
    const summaryAllowed = usePlanFeature("orders.pro").allowed;
    const processReturn = useProcessReturn();
    const undoReturn = useUndoReturn();
    const bulk = useBulkTakeIn();
    const { reasons } = useOrderReasons("reject", { enabledOnly: true, enabled: open });
    const reasonOptions = useMemo(() => reasons.map((r) => r.label_ar), [reasons]);

    const [qr, setQr] = useState<string>("");
    const [showPair, setShowPair] = useState(false);
    const [manualId, setManualId] = useState("");
    const [defaultReason, setDefaultReason] = useState("");
    const [summary, setSummary] = useState({ restock: 0, open_box: 0, write_off: 0 });
    const [lastConfirm, setLastConfirm] = useState<{ orderRowId: string; scannedRef: string; deltas: { restock: number; open_box: number; write_off: number } } | null>(null);
    const [handledOpen, setHandledOpen] = useState(false);
    const [tab, setTab] = useState<"parcels" | "prime_back" | "after_sale">("parcels");
    const prime = usePrimeQueues();
    const primeBackCount = prime.queues?.back.problems.length ?? 0;
    // What the courier says about an order's parcel: why it came back, and whether it is on its way back.
    const courierReasonOf = (orderId: string) => courierReturnReason(prime.data?.views.get(orderId));
    const primeReturningOf = (orderId: string) => {
        const view = prime.data?.views.get(orderId);
        return !!view && primeTrack(view).state === "returning";
    };
    // A card's «وصل؟ استلمه» opens the desk with its parcel on the scanned list.
    const intakeRequest = useOrderStore((s) => s.returnIntakeRequest);
    const clearIntakeRequest = useOrderStore((s) => s.requestReturnIntake);
    const { addByOrderId } = session;
    const arrived = useCallback((orderNumber: string) => {
        setTab("parcels");
        setShowPair(false);
        void addByOrderId(orderNumber, { exact: true });
    }, [addByOrderId]);
    const { t } = useLanguage();
    const { data: intake } = useAfterSaleIntake(open);
    const intakeCount = intake?.items.length ?? 0;
    const intakeOverdue = intake
        ? intake.items.filter((i) => isOverdue(i.created_at, new Date(), intake.overdueDays)).length
        : 0;

    const openOrderById = async (id: string) => {
        const order = await orderRepository.findById(id);
        if (order) onOpenOrder?.(order);
        else toast.error(t("intake.orderMissing"));
    };

    const changedByName = profile?.display_name || user?.email || "System";
    const changedByAvatar = (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;

    const tally = (destinations: ReturnItemDestination[]) => {
        const d = { restock: 0, open_box: 0, write_off: 0 };
        destinations.forEach((x) => { d[x.dest] += x.quantity; });
        return d;
    };

    useEffect(() => { if (open) primeOnFirstGesture(); }, [open]);

    // A card's request shows the scanned list (adjusted while rendering, not in an effect) …
    const [seenRequest, setSeenRequest] = useState<number | null>(null);
    if (open && intakeRequest && intakeRequest.at !== seenRequest) {
        setSeenRequest(intakeRequest.at);
        setTab("parcels");
        setShowPair(false);
    }
    // … and puts its parcel on it.
    useEffect(() => {
        if (!open || !intakeRequest) return;
        const number = prime.data?.orders.get(intakeRequest.orderId)?.order_id;
        clearIntakeRequest(null);
        if (number) void addByOrderId(number, { exact: true });
        else void orderRepository.findById(intakeRequest.orderId).then((order) => { if (order) void addByOrderId(order.order_id, { exact: true }); });
    }, [open, intakeRequest, prime.data, addByOrderId, clearIntakeRequest]);

    useEffect(() => {
        if (open && session.pairingUrl) {
            QRCode.toDataURL(session.pairingUrl, { width: 220, margin: 1 }).then(setQr).catch(() => setQr(""));
        }
    }, [open, session.pairingUrl]);

    useEffect(() => {
        if (open && session.selectedKey) session.refreshItem(session.selectedKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when the selection changes only; the session object is new every render
    }, [open, session.selectedKey]);

    const selected = session.items.find((i) => i.key === session.selectedKey) || null;
    const pending = session.items.filter((i) => i.result !== "done");
    const handled = session.items.filter((i) => i.result === "done");

    const renderRow = (i: ScannedReturn) => {
        const isSel = i.key === session.selectedKey;
        const itemCount = i.order?.items?.length || 0;
        return (
            <div key={i.key} onClick={() => session.setSelectedKey(i.key)}
                className={cn("group w-full flex items-center gap-2 px-3 py-2 rounded-xl mb-1.5 border cursor-pointer",
                    isSel ? "bg-[var(--ink)] text-white border-[var(--ink)] dark:border-white/30 dark:bg-white/10" : "bg-white border-[var(--card-border)] dark:bg-[#1A1A1A]",
                    i.result === "done" ? "opacity-60" : "")}>
                <span style={{ width: 8, height: 8, borderRadius: 9999, background: DOT[i.result], flexShrink: 0 }} />
                <div className="min-w-0 flex-1">
                    <div className="text-sm truncate font-medium">
                        #{i.orderId} · {i.order ? i.order.customer_name : t("intake.cockpit.notFound")}
                    </div>
                    {i.order && (
                        <div className={cn("flex items-center gap-1.5 mt-0.5 text-[10px] flex-wrap", isSel ? "text-white/70" : "text-muted")}>
                            {i.order.status === "in_transit" && primeReturningOf(i.order.id) ? (
                                <span className={cn("px-1.5 py-0.5 rounded-full font-semibold", getStatusBadgeStyle("rejected"))}>{t("intake.cockpit.returningBadge")}</span>
                            ) : (
                                <span className={cn("px-1.5 py-0.5 rounded-full font-semibold", getStatusBadgeStyle(i.order.status))}>{orderStatusLabel(i.order.status, i.order.is_return)}</span>
                            )}
                            <span>{t("intake.cockpit.items", { count: itemCount })}</span>
                            {i.order.city && <span>· {i.order.city}</span>}
                            <span>· {formatIQD(i.order.price || 0)}</span>
                        </div>
                    )}
                </div>
                <button type="button" title={t("intake.cockpit.remove")}
                    onClick={(e) => { e.stopPropagation(); session.removeItem(i.key); if (session.selectedKey === i.key) session.setSelectedKey(null); }}
                    className={cn("p-1 rounded-md shrink-0 opacity-0 group-hover:opacity-100 transition-opacity", isSel ? "hover:bg-white/20" : "hover:bg-black/10")}>
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>
        );
    };

    const confirm = (reasonLabel: string, destinations: ReturnItemDestination[]) => {
        if (!selected?.order) return;
        const current = selected;
        processReturn.mutate(
            { orderId: current.order!.id, tenantId, reasonLabel, changedByName, changedByAvatar, destinations },
            {
                onSuccess: () => {
                    toast.success(t("intake.toast.processed", { order: current.order!.order_id }));
                    session.markProcessed(current.orderId);
                    // Re-fetch so the row's status badge reflects the new 'rejected'
                    // state right away (stays greyed/handled), instead of showing the
                    // stale pre-return status until the order is reselected.
                    void session.refreshItem(current.key);
                    const d = tally(destinations);
                    setSummary((s) => ({ restock: s.restock + d.restock, open_box: s.open_box + d.open_box, write_off: s.write_off + d.write_off }));
                    setLastConfirm({ orderRowId: current.order!.id, scannedRef: current.orderId, deltas: d });
                    const next = session.items.find((i) => STILL_OPEN.has(i.result) && i.key !== current.key);
                    session.setSelectedKey(next?.key ?? null);
                },
                onError: (error) => {
                    if (!isAfterSaleRefusal(error)) { toast.error(t("intake.toast.processFailed")); return; }
                    toast.error(t("intake.toast.afterSaleSkipped", { numbers: `#${current.order!.order_id}` }));
                    void session.refreshItem(current.key);
                },
            }
        );
    };

    /** The parcel panel: what came back, why, and where each piece goes. */
    const parcelPanel = (item: ScannedReturn, order: Order) => (
        <ReturnDetailPanel
            key={order.id}
            order={order}
            isAnomaly={item.result === "anomaly" || item.result === "never_shipped"}
            isProcessing={processReturn.isPending}
            defaultReasonLabel={defaultReason}
            courierReason={courierReasonOf(order.id)}
            primeReturning={primeReturningOf(order.id)}
            onOpenOrder={onOpenOrder}
            onConfirm={confirm}
            onSkip={() => { session.removeItem(item.key); session.setSelectedKey(null); }}
        />
    );

    const handleUndo = () => {
        if (!lastConfirm) return;
        const lc = lastConfirm;
        undoReturn.mutate(lc.orderRowId, {
            onSuccess: () => {
                toast.success(t("intake.toast.undone"));
                session.markUnprocessed(lc.scannedRef);
                setSummary((s) => ({ restock: s.restock - lc.deltas.restock, open_box: s.open_box - lc.deltas.open_box, write_off: s.write_off - lc.deltas.write_off }));
                setLastConfirm(null);
                const it = session.items.find((i) => i.orderId === lc.scannedRef);
                if (it) session.setSelectedKey(it.key);
            },
            onError: () => toast.error(t("intake.toast.undoFailed")),
        });
    };

    /** Toasts what a bulk take-in did, by order number, and adds it to the session line. */
    const reportBulk = (result: TakeInResult, skipped: readonly Order[]) => {
        const add = { restock: 0, open_box: 0, write_off: 0 };
        for (const { destinations } of result.done) {
            const d = tally(destinations);
            add.restock += d.restock; add.open_box += d.open_box; add.write_off += d.write_off;
        }
        setSummary((s) => ({ restock: s.restock + add.restock, open_box: s.open_box + add.open_box, write_off: s.write_off + add.write_off }));
        if (result.done.length > 0) toast.success(t("intake.toast.bulkDone", { count: result.done.length }));
        const numbers = (orders: readonly Order[]) => orders.map((o) => `#${o.order_id}`).join("، ");
        if (result.failed.length > 0) toast.error(t("intake.toast.bulkFailed", { numbers: numbers(result.failed) }));
        if (skipped.length > 0) toast.error(t("intake.toast.bulkNoReason", { numbers: numbers(skipped) }));
        if (result.afterSale.length > 0) toast.warning(t("intake.toast.afterSaleSkipped", { numbers: numbers(result.afterSale) }));
    };

    /** Each target with the reason to file: the courier's, else the desk's default; none of either is skipped. */
    const withReasons = (orders: readonly Order[]) => {
        const targets: TakeInTarget[] = [];
        const skipped: Order[] = [];
        for (const order of orders) {
            const reasonLabel = courierReasonOf(order.id) ?? defaultReason;
            if (reasonLabel) targets.push({ order, reasonLabel });
            else skipped.push(order);
        }
        return { targets, skipped };
    };

    const waiting = session.items.filter((i) => i.result === "needs_action" && i.order);
    // Bulk needs a reason for every waiting parcel: the courier's, or the default.
    const bulkReady = waiting.length > 0 && (!!defaultReason || waiting.every((i) => courierReasonOf(i.order!.id) !== null));

    const bulkRestock = async () => {
        if (bulk.running) return;
        const { targets, skipped } = withReasons(waiting.map((i) => i.order!));
        if (targets.length === 0) { toast.error(t("intake.toast.pickReason")); return; }
        const result = await bulk.run(targets, { name: changedByName, avatar: changedByAvatar });
        for (const { order } of result.done) {
            const item = waiting.find((i) => i.order?.id === order.id);
            if (!item) continue;
            session.markProcessed(item.orderId); // the scanned ref, which may not be the order number
            void session.refreshItem(item.key); // keep the status badge in sync after bulk restock
        }
        setLastConfirm(null);
        const scannedAfterSale = session.items.flatMap((i) => (i.result === "after_sale" && i.order ? [i.order] : []));
        reportBulk({ ...result, afterSale: [...result.afterSale, ...scannedAfterSale] }, skipped);
    };

    /** «رجّعهن كلهن للرف» on the Prime tab: parcels already collected in Prime's app. */
    const takeAllIn = async (orderIds: string[]) => {
        if (bulk.running || !tenantId) return;
        let orders: Order[];
        try {
            orders = await orderRepository.findByIds(tenantId, orderIds);
        } catch {
            toast.error(t("intake.toast.processFailed"));
            return;
        }
        const { targets, skipped } = withReasons(orders);
        const result = targets.length > 0 ? await bulk.run(targets, { name: changedByName, avatar: changedByAvatar }) : { done: [], failed: [], afterSale: [] };
        setLastConfirm(null);
        reportBulk(result, skipped);
    };

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="md:max-w-7xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-3">
                        <span className="font-extrabold text-foreground">{t("intake.cockpit.title")}</span>
                        <button
                            type="button"
                            onClick={() => setShowPair((s) => !s)}
                            title={t("intake.cockpit.pairTip")}
                            className={`text-xs px-2 py-0.5 rounded-full cursor-pointer ${session.phoneConnected ? "bg-[var(--pastel-green)] text-green-700" : "bg-[var(--pastel-yellow)] text-amber-700"}`}>
                            <Smartphone className="w-3 h-3 inline -mt-0.5 me-1" />{session.phoneConnected ? t("intake.cockpit.phoneConnected") : t("intake.cockpit.tapToPair")}
                        </button>
                        <Link href="/returns" onClick={onClose}
                            className="text-xs inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--card-border)] text-muted hover:text-foreground hover:bg-black/5">
                            <ExternalLink className="w-3 h-3" /> {t("intake.cockpit.openPage")}
                        </Link>
                        {/* Counts and the undo/clear buttons sit together, clear of the close button. */}
                        <span className="ms-auto me-10 flex items-center gap-2">
                        <span className="text-xs text-muted">
                            {t("intake.cockpit.counts", { scanned: session.counts.scanned, processed: session.counts.processed, anomalies: session.counts.anomalies })}
                        </span>
                        {lastConfirm && (
                            <button type="button" onClick={handleUndo} disabled={undoReturn.isPending}
                                title={t("intake.cockpit.undoTip")}
                                className="text-xs inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[var(--card-border)] hover:bg-black/5 disabled:opacity-50">
                                <RotateCcw className="w-3 h-3" /> {t("intake.cockpit.undo")}
                            </button>
                        )}
                        {session.items.length > 0 && (
                            <button type="button"
                                onClick={() => { session.clearSession(); setSummary({ restock: 0, open_box: 0, write_off: 0 }); setLastConfirm(null); }}
                                title={t("intake.cockpit.clearTip")}
                                className="text-xs inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[var(--card-border)] hover:bg-black/5">
                                <Trash2 className="w-3 h-3" /> {t("intake.cockpit.clear")}
                            </button>
                        )}
                        </span>
                    </DialogTitle>
                </DialogHeader>

                <div role="tablist" data-slide-pick="" className="mb-3 inline-flex self-start rounded-xl border border-(--card-border) p-1 text-sm [--pick-bg:color-mix(in_srgb,var(--foreground)_5%,transparent)] [--pick-radius:8px]">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "parcels"}
                        onClick={() => setTab("parcels")}
                        className={cn("min-h-9 rounded-lg px-3", tab === "parcels" ? "bg-foreground/5 font-semibold text-foreground" : "text-muted")}
                    >
                        {t("intake.tab.parcels")}
                    </button>
                    {prime.connected && (
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === "prime_back"}
                            data-tab="prime_back"
                            onClick={() => setTab("prime_back")}
                            className={cn("flex min-h-9 items-center gap-1.5 rounded-lg px-3", tab === "prime_back" ? "bg-foreground/5 font-semibold text-foreground" : "text-muted")}
                        >
                            {t("intake.tab.primeBack")}
                            {primeBackCount > 0 && (
                                <span className="rounded-full bg-rose-600 px-1.5 text-[11px] font-semibold tabular-nums text-white">{primeBackCount}</span>
                            )}
                        </button>
                    )}
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "after_sale"}
                        onClick={() => setTab("after_sale")}
                        className={cn("flex min-h-9 items-center gap-1.5 rounded-lg px-3", tab === "after_sale" ? "bg-foreground/5 font-semibold text-foreground" : "text-muted")}
                    >
                        {t("intake.tab.afterSale")}
                        {intakeCount > 0 && (
                            <span className={cn(
                                "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                                intakeOverdue > 0 ? "bg-rose-600 text-white" : "bg-foreground/10 text-foreground",
                            )}>
                                {intakeOverdue > 0 ? `${intakeOverdue}/${intakeCount}` : intakeCount}
                            </span>
                        )}
                    </button>
                </div>

                {tab === "prime_back" ? (
                    <PrimeExpectedReturnsPanel prime={prime} onArrived={arrived} onTakeAllIn={(ids) => void takeAllIn(ids)} takingIn={bulk.progress} />
                ) : tab === "after_sale" ? (
                    <AfterSaleIntakePanel onOpenOrder={(id) => void openOrderById(id)} />
                ) : (<>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        const v = extractScannedOrderId(manualId);
                        if (v) { session.addByOrderId(v); setManualId(""); setShowPair(false); }
                    }}
                    className="flex items-center gap-2 mb-3"
                >
                    <input
                        value={manualId}
                        onChange={(e) => setManualId(e.target.value)}
                        placeholder={t("intake.cockpit.manualPlaceholder")}
                        className="flex-1 text-sm border border-[var(--card-border)] rounded-lg px-3 py-2 bg-white dark:bg-[#1A1A1A]"
                    />
                    <button type="submit" className="px-3 py-2 rounded-lg text-sm font-semibold bg-[var(--ink)] text-white">{t("intake.cockpit.add")}</button>
                </form>

                {session.items.length > 0 && !showPair && (
                    <div className="flex flex-col gap-2 mb-3 text-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-muted whitespace-nowrap">{t("intake.cockpit.defaultReason")}</span>
                            {/* One picker, as on the parcel panel (board idea c3: no «بدون» line). */}
                            <div className="flex-1">
                                <ReturnReasonPicker value={defaultReason} onChange={setDefaultReason} options={reasonOptions} />
                            </div>
                            <button type="button" onClick={() => void bulkRestock()} disabled={!bulkReady || bulk.running}
                                title={bulkReady ? t("intake.cockpit.restockAllTip") : t("intake.cockpit.pickReasonFirst")}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--card-border)] disabled:opacity-50 hover:bg-black/5 whitespace-nowrap">
                                <Layers className="w-3.5 h-3.5" /> {t("intake.cockpit.restockAll")}
                            </button>
                        </div>
                        {summaryAllowed && (summary.restock + summary.open_box + summary.write_off) > 0 && (
                            <div className="text-xs text-muted">
                                {t("intake.cockpit.sessionSummary", { restock: summary.restock, openBox: summary.open_box, writeOff: summary.write_off })}
                            </div>
                        )}
                    </div>
                )}

                {(session.items.length === 0 || showPair) ? (
                    <div className="flex flex-col items-center justify-center py-8 gap-3">
                        <p className="text-muted">
                            {session.phoneConnected ? t("intake.cockpit.rescanToPair") : t("intake.cockpit.scanToStart")}
                        </p>
                        {qr ? (
                            <Image src={qr} alt={t("intake.cockpit.pairingQr")} width={220} height={220} unoptimized />
                        ) : (
                            <div className="w-[220px] h-[220px] bg-[var(--background)] rounded-xl" />
                        )}
                        <p className="text-xs text-muted break-all max-w-sm text-center">{session.pairingUrl}</p>
                        {session.items.length > 0 && (
                            <button onClick={() => setShowPair(false)} className="mt-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--ink)] text-white">
                                {t("intake.cockpit.backToList", { count: session.counts.scanned })}
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="flex gap-4 min-h-[360px]">
                        <div className="w-1/3 border-r border-[var(--card-border)] pr-3 overflow-y-auto max-h-[60vh]">
                            <div className="flex items-center justify-between px-1 mb-1.5">
                                <span className="text-xs font-bold uppercase tracking-wide text-muted">{t("intake.cockpit.toHandle", { count: pending.length })}</span>
                                <span className="text-[11px] font-semibold text-muted">{t("intake.cockpit.scannedCount", { count: session.counts.scanned })}</span>
                            </div>
                            {pending.length === 0 && (
                                <div className="text-xs text-muted px-1 py-4 text-center">
                                    {handled.length > 0 ? t("intake.cockpit.allHandled") : t("intake.cockpit.nothingScanned")}
                                </div>
                            )}
                            {pending.map(renderRow)}

                            {handled.length > 0 && (
                                <div className="mt-2 border-t border-[var(--card-border)] pt-2">
                                    <button type="button" onClick={() => setHandledOpen((o) => !o)}
                                        className="w-full flex items-center gap-1.5 px-1 py-1 text-xs font-bold uppercase tracking-wide text-muted hover:text-foreground transition-colors">
                                        {handledOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                        {t("intake.cockpit.alreadyHandled", { count: handled.length })}
                                    </button>
                                    {handledOpen && <div className="mt-1">{handled.map(renderRow)}</div>}
                                </div>
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            {selected?.order && selected.result === "after_sale" ? (
                                <AfterSaleScanPanel
                                    key={selected.key}
                                    order={selected.order}
                                    shared={selected.shared}
                                    refused={parcelPanel(selected, selected.order)}
                                    onAllReceived={() => {
                                        session.markProcessed(selected.orderId);
                                        session.setSelectedKey(session.items.find((i) => STILL_OPEN.has(i.result) && i.key !== selected.key)?.key ?? null);
                                    }}
                                    onOpenOrder={onOpenOrder}
                                    onSkip={() => { session.removeItem(selected.key); session.setSelectedKey(null); }}
                                />
                            ) : selected?.order ? parcelPanel(selected, selected.order)
                            : selected ? (
                                <div className="text-sm text-rose-600">{t("intake.cockpit.orderNotFound", { id: selected.orderId })}</div>
                            ) : (
                                <div className="text-sm text-muted">{t("intake.cockpit.selectOne")}</div>
                            )}
                        </div>
                    </div>
                )}
                </>)}
            </DialogContent>
        </Dialog>
    );
}
