"use client";

import "./orders-dark.css";
import "./orders-card-tablet.css";
import { DuplicateConfirmDialog } from "@/components/orders/duplicate-confirm-dialog";
import { StockTodayDialog } from "@/components/orders/stock-today-on-demand";
import { StockShortfallDialog } from "@/components/orders/stock-shortfall-dialog";
import { OrderDialogs } from "@/components/orders/order-dialogs";
import { OrderBulkDialogsOnDemand } from "@/components/orders/order-bulk-dialogs-on-demand";
import { EASE_PANEL, EASE_CROSSFADE } from "@/components/layout/page-transition";
import { motion, AnimatePresence } from "framer-motion";
import { BimoOnOrders } from "@/components/helper/page/bimo-on-orders";
import { markOrdersScreen } from "@/lib/screen-mark";
import { ScrollToTopButton, BackupPrompt, IraqMap } from "@/components/orders/page/lazy";
import { useOrdersPageModel } from "@/components/orders/page/use-orders-page-model";
import { OrdersPageToolbar } from "@/components/orders/page/orders-page-toolbar";
import { OrdersPageList } from "@/components/orders/page/orders-page-list";
import { OrdersPageError } from "@/components/orders/page/orders-page-error";
import { useDropFirstText } from "@/hooks/use-first-text";
import { OrdersPageSkeleton } from "@/components/orders/page/orders-page-skeleton";

export default function OrdersPage() {
    const m = useOrdersPageModel();
    const { isMounted, isReturnsOpen, setIsReturnsOpen, isStockTodayOpen, setIsStockTodayOpen, isScannerOpen, setIsScannerOpen, error, refetch, getConfirmBlockingTwin, t, showDuplicates, handleSplitOrder, workflowTemplates, filteredOrders, duplicateGuard, stockGuard, writeStatusQuietly, guardedBulk, showMapPanel, displayedOrders, showArchived, listCountShown, isInitialLoading, setSelectedOrderWithFetch } = m;

    useDropFirstText(!isInitialLoading);

    return (
        <AnimatePresence mode="wait">
            {isInitialLoading ? (
                // No exit fade: the cards start fading in the moment they arrive,
                // instead of waiting 0.25 s on an outline fading to a blank page.
                <motion.div
                    key="skeleton"
                    className="min-h-screen bg-[var(--background)]"
                >
                    <OrdersPageSkeleton />
                </motion.div>
            ) : error ? (
                <motion.div
                    key="error"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="min-h-screen flex items-center justify-center"
                >
                    <OrdersPageError error={error} onRetry={() => void refetch()} />
                </motion.div>
            ) : (
                <motion.div
                    key="content"
                    initial="hidden"
                    animate="visible"
                    variants={{
                        hidden: { opacity: 0 },
                        visible: {
                            opacity: 1,
                            transition: {
                                duration: 0.3,
                                ease: EASE_CROSSFADE,
                                staggerChildren: 0.07,
                            },
                        },
                    }}
                >
                    <div ref={markOrdersScreen} className="bidi-text min-h-screen px-4 pt-4 pb-24 md:px-6 md:pt-6 lg:px-8 lg:pt-8 orders-page relative">
                        <div className="space-y-4 md:space-y-6">
                            <OrdersPageToolbar m={m} />

                            <OrdersPageList m={m} />
                        </div>

                        {/* Governorate Map Side Panel - Floating */}
                        <AnimatePresence initial={false}>
                            {showMapPanel && (
                                <motion.div
                                    initial={{ opacity: 0, x: 40 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 40 }}
                                    transition={{ duration: 0.3, ease: EASE_PANEL }}
                                    className="hidden lg:block fixed top-20 right-6 z-40"
                                >
                                    <div className="w-[340px] h-[420px] shadow-xl rounded-3xl overflow-hidden">
                                        <IraqMap orders={filteredOrders} />
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <BimoOnOrders />
                    </div>

                    {/*
                        ARCH-1: the modal tail — 325 lines of dialogs — used to sit
                        here. It is now two components split by what they act on: one
                        order, or a selection. Both read the store and the orders
                        context directly, because that is where their state already
                        lived; only what the page genuinely owns is passed in.
                    */}
                    <OrderDialogs
                        isMounted={isMounted}
                        isReturnsOpen={isReturnsOpen}
                        setIsReturnsOpen={setIsReturnsOpen}
                        isScannerOpen={isScannerOpen}
                        setIsScannerOpen={setIsScannerOpen}
                        workflowTemplates={workflowTemplates}
                        displayedOrders={displayedOrders}
                        onSplitConfirm={handleSplitOrder}
                        onStatusUpdate={writeStatusQuietly}
                        onOpenOrder={setSelectedOrderWithFetch}
                    />

                    <StockTodayDialog open={isStockTodayOpen} onOpenChange={setIsStockTodayOpen} />
                    <StockShortfallDialog {...stockGuard.dialogProps} />

                    {/* The archive is read whole; the other lists are whole once the page shows their count. */}
                    <OrderBulkDialogsOnDemand
                        bulk={guardedBulk}
                        listed={displayedOrders}
                        listIsComplete={showArchived || listCountShown}
                        getDispatchTwin={getConfirmBlockingTwin}
                    />

                    {/* Lives here rather than in either dialog group: it guards the
                        card, the table and the bulk bar alike. */}
                    <DuplicateConfirmDialog
                        {...duplicateGuard.dialogProps}
                        onCompare={showDuplicates}
                    />

                    {/* Scroll to Top Button */}
                    <ScrollToTopButton label={t("orders.scrollTop")} />

                    {/* Monthly Backup Reminder */}
                    <BackupPrompt />
                </motion.div>
            )}
        </AnimatePresence>
    );
}
