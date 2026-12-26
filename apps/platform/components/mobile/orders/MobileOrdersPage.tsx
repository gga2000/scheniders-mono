"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { balooArabic } from "@/app/fonts/baloo";
import { PhonePullRefresh } from "@/components/mobile/shell/phone-pull-refresh";
import { OrderListPreviewStrip } from "@/components/orders/order-list-preview-strip";
import { OrdersBlacklistNote } from "@/components/orders/orders-blacklist-note";
import { WaitingOrdersLine } from "@/components/orders/waiting-orders-line";
import { StockTodayDialog } from "@/components/orders/stock-today-on-demand";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useOpening } from "@/hooks/use-first-text";
import { useTextDir } from "@/hooks/use-language";
import { useOpenOrder } from "@/hooks/use-open-order";
import { useOrderRun } from "@/hooks/use-order-run";
import { useOrdersDrill } from "@/hooks/use-orders-drill";
import { useOrdersNarrowing } from "@/hooks/use-orders-narrowing";
import { usePermission } from "@/hooks/use-permission";
import { usePhoneMarkFacts } from "@/hooks/use-phone-mark-facts";
import { callsOn } from "@/lib/orders/order-run";
import { PERMISSIONS } from "@/lib/permissions";
import type { Order } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";
import { MobileOrdersList } from "./MobileOrdersList";
import { OrdersGap } from "./orders-gap";
import { OrdersHeader } from "./orders-header";
import { dropAll } from "./orders-narrowing";
import { OrdersOutline } from "./orders-outline";
import { OrdersTools } from "./orders-tools";
import { OpenOrderWindow, TemplatesWindow, useOrdersWindows } from "./orders-windows";
import { PhoneStatusDialogs } from "./phone-status-dialogs";
import { RunFinish } from "./run/run-finish";
import { RunProgress } from "./run/run-progress";
import { RunStrip } from "./run/run-strip";
import { usePhoneOrdersList } from "./use-phone-orders-list";
import { usePhoneStatusChanges } from "./use-phone-status-changes";

export function MobileOrdersPage() {
    useOrdersWindows();
    const dir = useTextDir();
    const { can } = usePermission();
    const {
        heldOrders,
        filteredOrders,
        fetchOrders,
        updateOrderStatus,
        updateOrder,
        deleteOrder,
        checkOrderIdExists,
        messageTemplates,
        filters,
        setFilters,
        filtersSettled,
        orderSearch,
        getConfirmBlockingTwin,
        exportOrders,
    } = useOrdersContext();

    // What Home, a link or the bell asked this page to show, as on the computer.
    useOrdersDrill({ filtersSettled, setFilters });
    const narrowing = useOrdersNarrowing();
    const list = usePhoneOrdersList(narrowing.length > 0);
    const opening = useOpening(list.gap?.is === "loading");

    const callStatus = callsOn(filters.status || "all");
    const run = useOrderRun(heldOrders, callStatus);

    // The open order lives in the store, not here: a tapped phone alert
    // (/orders?order=…, OrderSearchParamSync) opens it from outside this page.
    const { isModalOpen, selectedOrder, openOrderDetails, closeOrderDetails, inQueue } = useOrderStore(
        useShallow((state) => ({
            isModalOpen: state.isModalOpen,
            selectedOrder: state.selectedOrder,
            openOrderDetails: state.openOrderDetails,
            closeOrderDetails: state.closeOrderDetails,
            inQueue: state.primeQueue !== null || state.waitingBefore,
        })),
    );
    // The order on screen: one the merchant opened, over the one the run is at.
    const chosen = isModalOpen ? selectedOrder : null;
    const chosenRow = chosen && ([...run.known, ...filteredOrders].find((o) => o.id === chosen.id) ?? chosen);
    const openOrder = useOpenOrder(chosenRow ?? run.openOrder);
    const openRun = chosen ? null : run.run;
    const callsWait = Boolean(callStatus) && !inQueue && !list.previewing && list.gap?.is !== "loading" && !orderSearch.active && narrowing.length === 0 && run.due !== null && run.due > 1;
    const statusChanges = usePhoneStatusChanges({ orders: heldOrders, known: run.known, openOrder, getConfirmBlockingTwin, updateOrderStatus, follow: run.follow });

    const [toolsOpen, setToolsOpen] = useState(false);
    const [stockTodayOpen, setStockTodayOpen] = useState(false);
    const factsOf = usePhoneMarkFacts();
    const [templatePanelOpen, setTemplatePanelOpen] = useState(false);
    const [orderForTemplate, setOrderForTemplate] = useState<Order | null>(null);
    const openTemplatePanel = (order: Order) => {
        setOrderForTemplate(order);
        setTemplatePanelOpen(true);
    };

    const showAllDays = () => {
        setFilters((prev) => ({ ...prev, dateFrom: undefined, dateTo: undefined }));
        useOrderStore.getState().setDatePreset(null);
    };

    // ARCH-6: the order store is module-level, so an open modal, a bulk
    // selection or a half-finished inline edit outlived this page and came back
    // on the next visit — with a stale order snapshot behind it. Clear the
    // transient half on unmount; view preferences and filters persist as before.
    useEffect(() => {
        return () => {
            useOrderStore.getState().resetTransientState();
        };
    }, []);

    return (
        <div dir={dir} className={cn(balooArabic.variable, "flex min-h-screen flex-col bg-background pb-safe")}>
            <OrdersHeader listed={list.listed} countsHidden={list.countsHidden} narrowing={narrowing} opening={opening} onOpenTools={() => setToolsOpen(true)} />

            <PhonePullRefresh className="flex-1 pt-1" onRefresh={async () => { await fetchOrders(); }}>
                <div className="px-4 empty:hidden">
                    <OrdersBlacklistNote />
                    {!callsWait && <WaitingOrdersLine />}
                </div>
                {list.previewing && <OrderListPreviewStrip aboveMobileNav />}
                {/* The orders to call, whatever day they arrived. */}
                {!opening && (
                    <AnimatePresence initial={false}>
                        {callStatus && callsWait && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-4">
                                <div className="pb-3">
                                    <RunStrip status={callStatus} count={run.due ?? 0} busy={run.starting} onStart={() => void run.start(callStatus)}>
                                        <WaitingOrdersLine inside />
                                    </RunStrip>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                )}
                {opening ? (
                    <OrdersOutline onAllDays={showAllDays} />
                ) : list.gap ? (
                    <OrdersGap
                        gap={list.gap}
                        onAllDays={showAllDays}
                        onDropAll={narrowing.length > 0 && !orderSearch.active ? () => dropAll(narrowing) : undefined}
                    />
                ) : (
                    // While previewing, every row is inert: no status action
                    // or details until the window has loaded.
                    <div
                        inert={list.previewing}
                        aria-busy={list.previewing || undefined}
                        className={list.previewing ? "pointer-events-none select-none" : undefined}
                        data-orders-list-preview={list.previewing ? "" : undefined}
                    >
                        <MobileOrdersList
                            orders={list.rows}
                            byDay={!inQueue && !orderSearch.active}
                            partial={list.previewing}
                            onViewDetails={openOrderDetails}
                            onOpenStatus={statusChanges.askStatus}
                            onOpenTemplatePanel={openTemplatePanel}
                            factsOf={factsOf}
                        />
                    </div>
                )}
            </PhonePullRefresh>

            <OrdersTools
                open={toolsOpen}
                onClose={() => setToolsOpen(false)}
                dueTodayCount={list.dueTodayCount}
                riskCount={list.riskCount}
                onStockToday={() => setStockTodayOpen(true)}
                onExport={() => exportOrders(list.orders.map((order) => order.id))}
            />

            {/* The open order: one opened from the list or a link, or the one a run is at. */}
            <AnimatePresence>
                {openOrder && (
                    <OpenOrderWindow
                        key="open-order"
                        order={openOrder}
                        open
                        onClose={() => (openRun ? run.leave(openOrder.id) : closeOrderDetails())}
                        onUpdate={updateOrder}
                        onStatusUpdate={statusChanges.change}
                        onDelete={can(PERMISSIONS.DELETE_ORDERS) ? async (id) => {
                            const result = await deleteOrder(id);
                            if (result.success) run.drop(id);
                            return result;
                        } : undefined}
                        checkOrderIdExists={checkOrderIdExists}
                        messageTemplates={messageTemplates}
                        onOpenTemplatePanel={openTemplatePanel}
                        run={openRun ? { progress: <RunProgress run={openRun} />, waiting: openOrder.status === openRun.status, onNext: run.skip } : undefined}
                    />
                )}
            </AnimatePresence>
            <RunFinish run={openRun?.openId === null ? openRun : null} orders={run.known} rest={run.rest.length} onAgain={run.again} onClose={run.end} />

            <PhoneStatusDialogs changes={statusChanges} />
            <StockTodayDialog open={stockTodayOpen} onOpenChange={setStockTodayOpen} />

            {/* WhatsApp Template Panel */}
            {orderForTemplate && (
                <TemplatesWindow
                    order={orderForTemplate}
                    open={templatePanelOpen}
                    onClose={() => {
                        setTemplatePanelOpen(false);
                    }}
                    templates={messageTemplates}
                    // A message moves an order along, but does not answer it: a run stays on it.
                    onStatusUpdate={(id, next) => {
                        run.note(id, next);
                        void updateOrderStatus(id, next);
                    }}
                />
            )}
        </div>
    );
}
