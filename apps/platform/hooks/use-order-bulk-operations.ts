"use client";

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { orderWriteErrorMessage } from "@/lib/order-status-guard";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useOrderStore } from "@/store/use-order-store";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { toast, dismissToast, updateToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/lib/supabase";
import { getStatusLabel } from "@/lib/utils";
import { reportOrderError } from "@/lib/order-telemetry";
import { restoreDeletedOrders } from "@/app/actions/deleted-orders";
import { canShipWithoutSelection, changedSince, partitionByShipDay, statusesOf } from "@/lib/order-bulk-scope";
import { formatBulkProgress } from "@/lib/order-bulk-batches";
import { formatScheduledDate } from "@/lib/order-format-utils";
import { formatFailedOrderList, summarizeBulkFailures } from "@/lib/order-bulk-result";
import type { BulkStatusResult } from "@/hooks/use-order-crud";
import { downloadShippingSheet } from "@/lib/export-utils";
import { fetchCourierRows } from "@/lib/shipping/fetch-courier-rows";
import {
    targetCompany,
    targetCourierName,
    targetFileFormat,
    targetSheet,
    type ShipExportTarget,
} from "@/lib/shipping/export-columns";
import { useTenantBrand } from "@/hooks/chat/use-tenant-brand";

/**
 * Every bulk operation on the orders page, and the state its dialogs need.
 *
 * ARCH-1: this lived inline in `page.tsx` — ~340 lines of state, status
 * handlers, the courier export and the post-export "move to In Transit" prompt,
 * interleaved with rendering. Extracting the markup alone would have meant
 * threading eighteen props back into it; moving the state with the behaviour is
 * what makes the dialogs cheap to extract, and it is a real seam rather than a
 * cut: nothing here is about layout.
 *
 * Everything it needs comes from the shared context and the store, so the hook
 * takes no arguments and there is no wiring to get wrong at the call site.
 */
export function useOrderBulkOperations() {
    const {
        // A tick can be on any row on screen, the ones from outside the date window too.
        heldOrders: orders,
        filteredOrders,
        bulkUpdateStatus,
        bulkReschedule,
        bulkArchive,
        bulkUnarchive,
        bulkDelete,
        createBatch,
        ordersAreComplete,
        fetchOrders: refreshOrders,
    } = useOrdersContext();

    const selectedOrders = useOrderStore((s) => s.selectedOrders);
    const setSelectedOrders = useOrderStore((s) => s.setSelectedOrders);
    const { tenantId } = useAuth();
    const { t, language } = useLanguage();
    const { name: storeName } = useTenantBrand();

    const [isBulkProcessing, setIsBulkProcessing] = useState(false);
    // Re-entry is checked against a ref, not the state: a retry button on a
    // toast keeps the closure it was created with, where the state is stale.
    const bulkRunningRef = useRef(false);
    // The same goes for the orders a retry compares with.
    const ordersRef = useRef(orders);
    useLayoutEffect(() => {
        ordersRef.current = orders;
    });

    /**
     * What each order's status was when it was ticked. A tick means "this order
     * as I see it": once its status changes (a colleague cancels it, or it is
     * answered from its own card) it can leave the list while the tick stays,
     * and the next bulk action would change an order nobody is looking at.
     */
    const tickedAs = useRef(new Map<string, Order["status"]>());

    const sayChanged = (changed: readonly Order[]) => {
        const list = changed.map((o) => ({ id: o.id, order_id: `${o.order_id} (${getStatusLabel(o.status)})` }));
        toast({
            title: t("bulkFail.unticked", { count: changed.length }),
            description: t("bulkFail.untickedBody", { list: formatFailedOrderList(list.map((o) => o.id), list) }),
            variant: "warning",
            duration: 12000,
        });
    };

    /**
     * Run a bulk status change as background work.
     *
     * Nothing covers the page: one loading toast counts the orders off as each
     * small batch lands ("12 of 50 · 1 failed") while the employee keeps
     * scrolling and selecting. When it settles the toast is replaced by the
     * outcome — success, or which orders were left behind and why, with a
     * retry for exactly those. `isBulkProcessing` disables the bulk bar so the
     * same batch cannot be fired twice.
     *
     * The duplicate-dispatch and scheduled-day guards run BEFORE this, in the
     * handlers that pick `ids`; a retry re-sends a subset of ids those guards
     * already passed.
     */
    const runBulkStatus = async (
        asked: string[],
        status: Order["status"],
        onSettled?: (result: BulkStatusResult) => void,
        /** The statuses the merchant decided on; a later try leaves out orders that changed since. */
        seenAs: ReadonlyMap<string, Order["status"]> = statusesOf(ordersRef.current, asked),
    ): Promise<BulkStatusResult | undefined> => {
        if (bulkRunningRef.current) return undefined;
        const changed = changedSince(ordersRef.current, asked, seenAs);
        if (changed.length > 0) sayChanged(changed);
        const ids = asked.filter((id) => !changed.some((o) => o.id === id));
        if (ids.length === 0) return undefined;
        bulkRunningRef.current = true;
        setIsBulkProcessing(true);
        const toastId = toast.loading(
            t("orders.bulk.updating", { count: ids.length }),
            formatBulkProgress({ done: 0, total: ids.length, succeeded: 0, failed: 0 }, t),
        );
        try {
            const result = await bulkUpdateStatus(ids, status, {
                notify: false,
                onProgress: (progress) => updateToast(toastId, { description: formatBulkProgress(progress, t) }),
            });
            dismissToast(toastId);

            const alreadyThere = result.unchangedIds.length > 0
                ? t("orders.bulk.alreadyThere", { count: result.unchangedIds.length, status: getStatusLabel(status) })
                : undefined;
            if (result.attempted === 0 && alreadyThere) {
                toast({ title: alreadyThere });
            } else if (result.failures.length === 0) {
                toast({
                    title: t("toast.statusUpdatedDescCount", { count: result.count, status: getStatusLabel(status) }),
                    description: alreadyThere,
                    variant: "success",
                });
            } else {
                const summary = summarizeBulkFailures(result.failures, orders, result.attempted, t);
                toast({
                    title: summary.title,
                    description: summary.description,
                    variant: result.count === 0 ? "error" : "warning",
                    duration: 20000,
                    action: summary.retryableIds.length > 0
                        ? {
                            label: t("orders.bulk.retry").replace("{count}", String(summary.retryableIds.length)),
                            onClick: () => { void runBulkStatus(summary.retryableIds, status, onSettled, seenAs); },
                        }
                        : undefined,
                });
            }
            onSettled?.(result);
            return result;
        } catch (error) {
            dismissToast(toastId);
            toast.error(t("toast.updateFailed"), error instanceof Error ? error.message : String(error));
            return undefined;
        } finally {
            bulkRunningRef.current = false;
            setIsBulkProcessing(false);
        }
    };

    /**
     * Selection after a run: what is done is unticked. The orders that did not
     * change stay (so the bulk bar can retry them too), and so do any held back
     * or ticked while it ran.
     */
    const untick = (done: readonly string[]) => {
        const left = new Set(useOrderStore.getState().selectedOrders);
        for (const id of done) left.delete(id);
        setSelectedOrders(left);
    };
    const untickDone = (result: BulkStatusResult) => untick([...result.succeededIds, ...result.unchangedIds]);

    // Reschedule dialog: the dialog picks the day and the orders that may move.
    const [rescheduleOpen, setRescheduleOpen] = useState(false);

    /**
     * Move `ids` to `day` (null clears the postponement) as background work,
     * like a bulk status change: a counting toast, then the outcome, with the
     * orders that did not move left selected and a retry for exactly those.
     * `skipped` is how many selected orders the dialog held back (finished or
     * already with the courier); they stay selected and are named in the result.
     */
    const executeReschedule = async (
        ids: string[],
        day: string | null,
        skipped: readonly string[] = [],
    ): Promise<BulkStatusResult | undefined> => {
        if (bulkRunningRef.current || ids.length === 0) return undefined;
        bulkRunningRef.current = true;
        setIsBulkProcessing(true);
        setRescheduleOpen(false);
        const toastId = toast.loading(
            t("orders.bulk.rescheduling", { count: ids.length }),
            formatBulkProgress({ done: 0, total: ids.length, succeeded: 0, failed: 0 }, t),
        );
        try {
            const result = await bulkReschedule(ids, day, {
                onProgress: (progress) => updateToast(toastId, { description: formatBulkProgress(progress, t) }),
            });
            dismissToast(toastId);

            const skippedNote = skipped.length > 0
                ? t("orders.bulk.rescheduleSkipped", { count: skipped.length })
                : undefined;

            if (result.failures.length === 0) {
                toast({
                    title: day
                        ? t("orders.bulk.rescheduled", { count: result.count, date: formatScheduledDate(day, language) })
                        : t("orders.bulk.rescheduleCleared", { count: result.count }),
                    description: skippedNote,
                    variant: "success",
                });
            } else {
                const summary = summarizeBulkFailures(result.failures, orders, result.attempted, t);
                toast({
                    title: summary.title,
                    description: [summary.description, skippedNote].filter(Boolean).join(". "),
                    variant: result.count === 0 ? "error" : "warning",
                    duration: 20000,
                    action: summary.retryableIds.length > 0
                        ? {
                            label: t("orders.bulk.retry").replace("{count}", String(summary.retryableIds.length)),
                            onClick: () => { void executeReschedule(summary.retryableIds, day, skipped); },
                        }
                        : undefined,
                });
            }
            untickDone(result);
            return result;
        } catch (error) {
            dismissToast(toastId);
            toast.error(t("toast.updateFailed"), error instanceof Error ? error.message : String(error));
            return undefined;
        } finally {
            bulkRunningRef.current = false;
            setIsBulkProcessing(false);
        }
    };

    // Handle bulk actions
    /**
     * ARCH-1: nine bulk handlers were byte-identical apart from the status, and
     * three of them shared one message — bulk "deliver" and bulk "reject" both
     * told the operator the orders had been *confirmed*. One factory removes the
     * duplication and makes the message follow the status it actually applied.
     */
    const makeBulkStatusHandler = (status: Order["status"]) => async () => {
        await runBulkStatus(Array.from(selectedOrders), status, untickDone);
    };

    const handleBulkConfirm = makeBulkStatusHandler("confirmed");
    const handleBulkDeliver = makeBulkStatusHandler("delivered");
    const handleBulkReject = makeBulkStatusHandler("rejected");

    const handleBulkArchive = async () => {
        if (bulkRunningRef.current) return;
        const ids = Array.from(selectedOrders);
        bulkRunningRef.current = true;
        setIsBulkProcessing(true);
        const toastId = toast.loading(t("orders.bulk.archiving", { count: ids.length }));
        try {
            const result = await bulkArchive(ids);
            dismissToast(toastId);
            if (result.success) {
                const archivedIds = result.archivedIds;
                // The ones left behind stay ticked, so what stops them can be done without picking them again.
                untick(archivedIds);
                // None was written: the hook has already said which were left.
                if (archivedIds.length === 0) return;
                toast({
                    title: t("toast.ordersArchived"),
                    description: t("toast.ordersArchivedDesc", { count: archivedIds.length }),
                    variant: "success",
                    action: {
                        label: t("toast.undo"),
                        onClick: async () => {
                            const undoRes = await bulkUnarchive(archivedIds);
                            if (undoRes.success) {
                                toast.success(t("toast.ordersRestored"), t("toast.ordersRestoredDesc"));
                            } else {
                                toast.error(t("toast.updateFailed"), undoRes.error);
                            }
                        }
                    }
                });
            }
            else toast.error(t("toast.archiveFailed"), result.error);
        } catch (error) {
            // A thrown request used to leave the "Archiving…" toast up forever.
            dismissToast(toastId);
            toast.error(t("toast.archiveFailed"), error instanceof Error ? error.message : String(error));
        } finally {
            bulkRunningRef.current = false;
            setIsBulkProcessing(false);
        }
    };

    // Delete confirmation dialog state
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [deleteCountdown, setDeleteCountdown] = useState(5);
    const [isDeleting, setIsDeleting] = useState(false);
    // Ship export confirmation dialog state
    const [shipConfirmOpen, setShipConfirmOpen] = useState(false);
    const [shipConfirmKey, setShipConfirmKey] = useState(0);
    // Post-export: prompt to move newly-exported orders from Confirmed → In Transit
    const [moveTransitOpen, setMoveTransitOpen] = useState(false);
    const [pendingTransitIds, setPendingTransitIds] = useState<string[]>([]);
    const [pendingTransitPrevStatuses, setPendingTransitPrevStatuses] = useState<{ id: string; status: Order["status"] }[]>([]);
    // The courier they went to, written on each order moved ("sent to …").
    const [pendingTransitCourier, setPendingTransitCourier] = useState("");

    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (deleteConfirmOpen && deleteCountdown > 0) {
            timer = setTimeout(() => setDeleteCountdown(prev => prev - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [deleteConfirmOpen, deleteCountdown]);

    useEffect(() => {
        const seen = tickedAs.current;
        for (const id of [...seen.keys()]) if (!selectedOrders.has(id)) seen.delete(id);
        for (const [id, status] of statusesOf(orders, selectedOrders)) if (!seen.has(id)) seen.set(id, status);
        // A running action moves the statuses itself, and unticks what it did.
        if (bulkRunningRef.current) return;
        const changed = changedSince(orders, selectedOrders, seen);
        if (changed.length === 0) return;
        const left = new Set(selectedOrders);
        for (const { id } of changed) left.delete(id);
        setSelectedOrders(left);
        sayChanged(changed);
        // With nothing ticked the courier file means "the whole list": never
        // let an open question turn into that one.
        if (left.size === 0) {
            setShipConfirmOpen(false);
            setDeleteConfirmOpen(false);
            setRescheduleOpen(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- sayChanged only reads the language
    }, [orders, selectedOrders, isBulkProcessing, setSelectedOrders]);

    const handleBulkDelete = async () => {
        setDeleteCountdown(5);
        setDeleteConfirmOpen(true);
    };

    const executeDelete = async () => {
        setIsDeleting(true);
        const ids = Array.from(selectedOrders);
        const toastId = toast.loading(t("orders.bulk.deleting", { count: ids.length }));
        let result: Awaited<ReturnType<typeof bulkDelete>>;
        try {
            result = await bulkDelete(ids);
        } catch (error) {
            // Without this the dialog stayed on "deleting" with its toast up.
            toast.error(t("toast.deleteFailed"), error instanceof Error ? error.message : String(error));
            return;
        } finally {
            dismissToast(toastId);
            setIsDeleting(false);
            setDeleteConfirmOpen(false);
            setDeleteCountdown(5);
        }

        if (!result.success && (!result.count || result.count === 0)) {
            toast.error(t("toast.deleteFailed"), result.error || t("toast.deleteFailedDesc"));
            return;
        }

        const deletedCount = result.count || 0;
        if (deletedCount < ids.length) {
            const deletedIdSet = new Set(result.deletedIds || []);
            setSelectedOrders(new Set(ids.filter(id => !deletedIdSet.has(id))));

            const shipped = result.shippedOrderNumbers ?? [];
            toast.warning(
                t("orders.bulk.partialDeleteTitle"),
                shipped.length > 0
                    ? t("orders.trash.shipped", { numbers: shipped.join(", ") })
                    : t("orders.bulk.partialDeleteBody", { done: deletedCount, count: ids.length }),
            );
            return;
        }

        // WF-2: delete is a soft delete (deleted_at): the rows stay in Trash
        // until restored or purged after 30 days (/api/cron/cleanup-deleted-
        // orders, daily). Offer the undo directly rather than making the
        // operator find the trash screen.
        const deletedIds = result.deletedIds ?? ids;
        toast({
            title: t("toast.ordersDeleted"),
            description: t("toast.ordersDeletedDesc", { count: deletedCount }),
            variant: "success",
            duration: 20000,
            action: {
                label: t("toast.undo"),
                onClick: async () => {
                    const res = await restoreDeletedOrders(deletedIds);
                    if (!res.success) {
                        toast.error(t("toast.updateFailed"), res.takenBack ? t("orders.status.secondRefund") : orderWriteErrorMessage(new Error(res.error), t));
                        return;
                    }
                    await refreshOrders();
                    toast.success(
                        t("toast.ordersRestored"),
                        t("toast.ordersRestoredCountDesc", { count: res.restored ?? 0 }),
                    );
                },
            },
        });
        setSelectedOrders(new Set());
    };

    // Additional bulk status handlers
    const handleBulkNew = makeBulkStatusHandler("new");
    const handleBulkContacted = makeBulkStatusHandler("contacted");
    /**
     * Bulk "In Transit" hands orders to the courier, so it skips any order
     * scheduled for a later day — shipping it would silently undo the
     * postponement. The export flow asks; this quick action holds them back
     * and says so. Move one individually to send it early.
     */
    const handleBulkInTransit = async () => {
        const selected = orders.filter(o => selectedOrders.has(o.id));
        const { scheduledLater } = partitionByShipDay(selected);
        if (scheduledLater.length === 0) {
            return makeBulkStatusHandler("in_transit")();
        }

        const heldBack = new Set(scheduledLater.map(o => o.id));
        const ids = Array.from(selectedOrders).filter(id => !heldBack.has(id));
        toast.warning(
            t("orders.bulk.keptBackTitle", { count: scheduledLater.length }),
            t("orders.bulk.keptBackBody"),
        );
        if (ids.length === 0) return;
        // Leave the held-back orders selected so the merchant sees which they were.
        await runBulkStatus(ids, "in_transit", untickDone);
    };
    const handleBulkCompleted = makeBulkStatusHandler("completed");
    const handleBulkNoResponse = makeBulkStatusHandler("no_response");
    const handleBulkSuspend = makeBulkStatusHandler("suspended");

    // One object: what the bulk bar can put the ticked orders through.
    const bulkActions = {
        confirm: handleBulkConfirm,
        contacted: handleBulkContacted,
        deliver: handleBulkDeliver,
        reject: handleBulkReject,
        completed: handleBulkCompleted,
        inTransit: handleBulkInTransit,
        noResponse: handleBulkNoResponse,
        setNew: handleBulkNew,
        suspend: handleBulkSuspend,
        reschedule: () => setRescheduleOpen(true),
        archive: handleBulkArchive,
        remove: handleBulkDelete,
    };

    const handleShipExport = async (
        target: ShipExportTarget,
        {
            includeScheduledLater = false,
            skipIds = [],
        }: {
            includeScheduledLater?: boolean;
            /** Orders already sent to a courier that the merchant chose not to send again. */
            skipIds?: readonly string[];
        } = {},
    ) => {
        // Shipping with nothing selected means "everything matching my filter".
        // That is only true while the cached list IS the complete filtered set;
        // against a windowed list it would hand the courier whichever orders
        // happened to be loaded. Refuse rather than dispatch the wrong set.
        if (!canShipWithoutSelection({ selectedCount: selectedOrders.size, ordersAreComplete })) {
            toast.warning(t("shipExport.toast.selectFirst"), t("shipExport.toast.selectFirstBody"));
            return;
        }
        if (!tenantId) return;

        const inScope: Order[] = selectedOrders.size > 0
            ? orders.filter(o => selectedOrders.has(o.id))
            : filteredOrders;

        // Orders postponed to a later day stay home unless the merchant ticked
        // "include" in the confirmation dialog: handing one to the courier
        // today would silently undo the postponement. Orders already sent to a
        // courier stay out unless the merchant chose to send them again.
        const { shippable, scheduledLater } = partitionByShipDay(inScope);
        const skip = new Set(skipIds);
        const chosen = (includeScheduledLater ? inScope : shippable).filter(o => !skip.has(o.id));

        if (chosen.length === 0) {
            toast.warning(
                t("shipExport.toast.nothing"),
                scheduledLater.length > 0 ? t("shipExport.toast.nothingLater") : t("shipExport.toast.nothingSelected"),
            );
            return;
        }

        const company = targetCompany(target);
        const courierName = targetCourierName(target);
        let ids = chosen.map(o => o.id);

        // OBS-3: shipping-submission failure rate was unanswerable because only
        // successful exports left a trace — `print_batches` is written on
        // success, and a failure showed a toast and nothing else. Every attempt
        // is now recorded, including which half of it failed, with the orders
        // it carried (Fermi B4: the next export asks before sending them
        // again). The tenant is validated inside the function, not taken on trust.
        const recordExportOutcome = async (
            succeeded: boolean,
            failureStage?: 'file' | 'batch_record',
            errorMessage?: string,
        ) => {
            const { error } = await supabase.rpc('log_shipping_export', {
                p_tenant_id: tenantId,
                p_company: company,
                p_order_count: ids.length,
                p_succeeded: succeeded,
                p_failure_stage: failureStage ?? null,
                p_error_message: errorMessage ?? null,
                p_order_ids: ids,
                p_courier_name: target.kind === 'layout' ? courierName : null,
            });
            if (error) {
                // Never let the audit write change what the operator is told
                // about their export — report it and carry on.
                reportOrderError(error, {
                    operation: "orders-ship-export-outcome-record",
                    extra: { company, orderCount: ids.length, succeeded },
                });
            }
        };

        try {
            // The sheet is built from the orders as they are now, read by id:
            // the list holds fewer columns than a courier needs.
            const rows = await fetchCourierRows(tenantId, ids);
            if (rows.length === 0) {
                toast.warning(t("shipExport.toast.nothing"), t("shipExport.toast.nothingSelected"));
                return;
            }
            ids = rows.map(r => r.id);
            const sheet = targetSheet(target, rows, { storeName: storeName ?? "", date: new Date() });

            // Generate the file before recording the batch. The batch row used to
            // be inserted first, so an export that threw left a committed row
            // claiming a shipment that never left.
            await downloadShippingSheet(sheet, targetFileFormat(target));

            // Prime and Al-Waseet exports also keep their export batch (the
            // printing page lists them); the log is the record for the rest.
            let batchError: string | null = null;
            if (target.kind !== 'layout') {
                const batchName = `${courierName} Export ${new Date().toLocaleDateString('en-GB')}`;
                const batch = await createBatch(batchName, ids, target.kind, "invoice");
                if (!batch.success) batchError = batch.error || "Failed to create export batch";
            }

            // Capture previous statuses for undo capability
            const exported = new Set(ids);
            const previousStatuses = chosen.filter(o => exported.has(o.id)).map(o => ({ id: o.id, status: o.status }));
            setSelectedOrders(new Set());

            const keptBack = !includeScheduledLater && scheduledLater.length > 0
                ? ` ${t("shipExport.toast.keptBack", { count: scheduledLater.length })}`
                : "";
            if (batchError === null) {
                await recordExportOutcome(true);
                toast.success(
                    t("shipExport.toast.done"),
                    t("shipExport.toast.doneBody", { count: ids.length, courier: courierName }) + keptBack,
                );
            } else {
                await recordExportOutcome(false, 'batch_record', batchError);
                // The file is already in the operator's hands, so this is not an
                // export failure — say exactly what did and did not happen.
                reportOrderError(new Error(batchError), {
                    operation: "orders-ship-export-batch-record",
                    extra: { company, orderCount: ids.length },
                });
                toast.warning(
                    t("shipExport.toast.notRecorded"),
                    t("shipExport.toast.notRecordedBody", { count: ids.length, courier: courierName }),
                );
            }

            // Prompt to move the exported orders to In Transit, with this courier
            setPendingTransitIds(ids);
            setPendingTransitPrevStatuses(previousStatuses);
            setPendingTransitCourier(courierName);
            setMoveTransitOpen(true);
        } catch (err) {
            const message = err instanceof Error ? err.message : t("shipExport.toast.failedBody");
            await recordExportOutcome(false, 'file', message);
            toast.error(t("shipExport.toast.failed"), message);
        }
    };

    /** Write (or clear, with "") which courier these orders went to. */
    const markCourier = async (orderIds: string[], courier: string) => {
        if (!tenantId || orderIds.length === 0) return;
        const { error } = await supabase.rpc('mark_orders_sent_with_courier', {
            p_tenant_id: tenantId,
            p_order_ids: orderIds,
            p_courier_name: courier,
        });
        if (error) {
            // The statuses already moved; only the courier's name is missing.
            reportOrderError(error, { operation: "orders-ship-export-mark-courier", extra: { count: orderIds.length } });
            toast.warning(t("shipExport.toast.courierNotSaved"), error.message);
        }
    };

    const handleConfirmMoveToTransit = async () => {
        const ids = pendingTransitIds;
        const previousStatuses = pendingTransitPrevStatuses;
        const courier = pendingTransitCourier;
        if (ids.length === 0) return;

        const moved = await runBulkStatus(ids, "in_transit", undefined, new Map(previousStatuses.map((o) => [o.id, o.status])));
        if (!moved) return;
        // Orders sent out again were in transit already: they did not move, but the courier is new.
        await markCourier(moved.unchangedIds, courier);
        // Nothing moved: there is nothing to undo.
        if (moved.count === 0) return;
        const movedIds = new Set(moved.succeededIds);
        // API couriers (Prime, Al-Waseet by API) keep their own record; the
        // name is for orders that left in an export file.
        await markCourier([...movedIds], courier);
        toast({
            title: t("toast.statusUpdatedDescCount", { count: moved.count, status: getStatusLabel("in_transit") }),
            description: t("bulkFail.undoHint"),
            variant: "success",
            duration: 20000,
            action: {
                label: t("toast.undo"),
                onClick: async () => {
                    const byStatus = new Map<Order["status"], string[]>();
                    previousStatuses.forEach(({ id, status }) => {
                        if (!movedIds.has(id)) return;
                        const group = byStatus.get(status) || [];
                        group.push(id);
                        byStatus.set(status, group);
                    });
                    let restored = 0;
                    for (const [status, orderIds] of byStatus) {
                        // Each group reports its own partial failure; count what landed.
                        const res = await bulkUpdateStatus(orderIds, status);
                        restored += res.count;
                    }
                    await markCourier([...movedIds], "");
                    if (restored === movedIds.size) {
                        toast.success(t("toast.ordersRestored"), t("toast.ordersRestoredDesc"));
                    }
                }
            }
        });
        setPendingTransitIds([]);
        setPendingTransitPrevStatuses([]);
        setPendingTransitCourier("");
    };

    return {
        isBulkProcessing,
        bulkActions,
        // Reschedule
        rescheduleOpen,
        setRescheduleOpen,
        executeReschedule,
        // Delete confirmation
        deleteConfirmOpen,
        setDeleteConfirmOpen,
        deleteCountdown,
        setDeleteCountdown,
        isDeleting,
        executeDelete,
        // Courier export
        shipConfirmOpen,
        setShipConfirmOpen,
        shipConfirmKey,
        setShipConfirmKey,
        handleShipExport,
        // Post-export prompt
        moveTransitOpen,
        setMoveTransitOpen,
        pendingTransitIds,
        pendingTransitCourier,
        handleConfirmMoveToTransit,
    };
}

export type OrderBulkOperations = ReturnType<typeof useOrderBulkOperations>;
