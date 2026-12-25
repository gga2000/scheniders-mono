"use client";

import { useState } from "react";
import type { Order } from "@/lib/supabase";
import { supabase } from "@/lib/supabase";
import type { usePrinting } from "@/hooks/use-printing";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { openPrintWindow, runFileNames, shippingLabelsDocument, writePrintWindow, type LabelBrand } from "@/lib/shipping-labels";
import { downloadLabelPdf } from "@/lib/pdf-download";
import { loadAfterSalePickups } from "@/lib/after-sale/label-pickups";
import { loadProductMarks } from "@/lib/label-marks-load";
import { getQueueFlags, hasBlockingFlag } from "@/lib/dispatch-queue";
import { primeReadyStatus } from "@/lib/prime/status-map";
import { primeMustNotShip } from "@/lib/prime/desk-state";
import type { PrimeFailureReason, PrimeSendProgress, PrimeSendResult, usePrimeLink } from "@/hooks/use-prime-link";

type Printing = ReturnType<typeof usePrinting>;

/** An order taken out of a run, and why it must not ship. */
type LeftOut = { order: Order; reason: PrimeFailureReason };

/** Ids per status read; the ids travel in the URL. */
const STATUS_READ_CHUNK = 100;

/**
 * The run's orders split by their status in the database now. The desk's list
 * can be minutes old: an order a colleague cancelled or moved back meanwhile
 * must not ship.
 */
async function splitByStatusNow(orders: Order[]): Promise<{ ready: Order[]; leftOut: LeftOut[] }> {
    const statusOf = new Map<string, string>();
    for (let i = 0; i < orders.length; i += STATUS_READ_CHUNK) {
        const ids = orders.slice(i, i + STATUS_READ_CHUNK).map((o) => o.id);
        const { data, error } = await supabase.from("orders").select("id, status").in("id", ids).is("deleted_at", null);
        if (error) throw error;
        for (const row of data ?? []) statusOf.set(row.id, row.status);
    }
    const ready: Order[] = [];
    const leftOut: LeftOut[] = [];
    for (const order of orders) {
        const status = statusOf.get(order.id);
        if (status === primeReadyStatus(order)) ready.push(order);
        else leftOut.push({ order, reason: status === undefined ? "not_found" : "not_confirmed" });
    }
    return { ready, leftOut };
}

/** The labels file of a run, while it is being made and once it is here. */
export interface LabelsFile {
    orders: Order[];
    here: boolean;
}

interface DispatchRunOptions {
    printing: Printing;
    /** Reports partial failures itself; `count` and `succeededIds` are the orders that actually moved. */
    bulkUpdateStatus: (ids: string[], status: Order["status"]) => Promise<{ count: number; succeededIds: string[] }>;
    /** The tenant's Prime API link; without one the run downloads the Prime Excel file. */
    prime: Pick<ReturnType<typeof usePrimeLink>, "connected" | "send">;
    /** What this shop's labels carry beyond the order (see useLabelBrand). */
    labelBrand: LabelBrand;
    /**
     * False for a shop on another delivery company without the Prime link
     * (hooks/use-dispatch-courier.ts): a run is the labels PDF alone, with no
     * Prime file, and is saved as a label run.
     */
    withPrime: boolean;
}

/**
 * Everything the dispatch desk does to orders: 80x120 labels (PDF or print),
 * the Prime hand-off and the status move that follows it. Labels never move an
 * order; only the hand-off does. Each run is recorded so a printed order never
 * looks unprinted and an old run can be printed again.
 */
export function useDispatchRun({ printing, bulkUpdateStatus, prime, labelBrand, withPrime }: DispatchRunOptions) {
    const { t } = useLanguage();
    const [pdfLoading, setPdfLoading] = useState(false);
    const [shipping, setShipping] = useState(false);
    // The labels file of the run being shipped: the orders in it, and whether it has reached the browser.
    const [labelsFile, setLabelsFile] = useState<LabelsFile | null>(null);
    // The last run's hand-off to Prime as it goes: the desk marks each parcel as it gets its case number.
    const [primeProgress, setPrimeProgress] = useState<PrimeSendProgress | null>(null);

    // Refund / replacement labels list what the courier takes back from the customer.
    // Each parcel's tape and rule box follow its products, read fresh for every run.
    const labelsDocument = async (orders: Order[], autoPrint: boolean) => {
        const [pickups, productMarks] = await Promise.all([loadAfterSalePickups(orders), loadProductMarks(orders)]);
        return shippingLabelsDocument(orders, { ...labelBrand, productMarks }, pickups, { autoPrint });
    };

    // The output has already left the app by the time this runs, so a failed record must be loud:
    // unrecorded prints look "never printed" and get printed twice.
    const recordRun = async (orders: Order[]): Promise<void> => {
        const now = new Date();
        const batchName = `${now.toLocaleDateString("en-GB")} ${now.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
        })}`;
        const recorded = await printing.recordPrint(orders.map((o) => o.id), batchName);
        if (!recorded.success) toast.error(t("printing.notRecordedTitle"), recorded.error);
    };

    // Refuse orders a courier could not deliver to; returns true when the run may go ahead.
    const checkPrintable = (orders: Order[]): boolean => {
        const unprintable = orders.filter((o) => hasBlockingFlag(getQueueFlags(o)));
        if (unprintable.length === 0) return true;
        toast.warning(t("printing.blockedTitle", { count: unprintable.length }), t("printing.blockedBody"));
        return false;
    };

    const printLabels = async (orders: Order[]) => {
        if (orders.length === 0 || !checkPrintable(orders)) return;

        // Opened before any await so pop-up blockers allow it.
        const printWindow = openPrintWindow();
        if (!printWindow) {
            toast.error(t("printing.popupBlockedTitle"), t("printing.popupBlockedBody"));
            return;
        }
        const html = await labelsDocument(orders, true);
        // Record before the print dialog opens: the dialog pauses this tab until it is
        // closed, so a record queued after it is lost if the tab is reloaded meanwhile.
        await recordRun(orders);
        writePrintWindow(printWindow, html);
    };

    // Server-side Chromium renders the same document as the print window, as vector PDF.
    const renderPdf = async (orders: Order[], filename: string): Promise<boolean> => {
        const html = await labelsDocument(orders, false);
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
            toast.error(t("printing.signInAgainTitle"), t("printing.signInAgainBody"));
            return false;
        }
        try {
            await downloadLabelPdf(html, filename, session.access_token, "80mm", "120mm");
            return true;
        } catch (err) {
            console.error("PDF generation error:", err);
            toast.error(t("printing.pdfFailedTitle"), t("printing.pdfFailedBody"));
            return false;
        }
    };

    /** Labels only, as a PDF (a past run printed again). No order moves. */
    const downloadLabels = async (orders: Order[]) => {
        if (orders.length === 0 || !checkPrintable(orders)) return;
        setPdfLoading(true);
        try {
            if (await renderPdf(orders, runFileNames(orders.length).labels)) await recordRun(orders);
        } finally {
            setPdfLoading(false);
        }
    };

    /** "3 × phone not 11 digits · 1 × <Prime's own reason>" for the failed orders of a run. */
    const failureSummary = (failed: Extract<PrimeSendResult, { connected: true }>["failed"]): string => {
        const counts = new Map<string, number>();
        for (const f of failed) {
            const label = f.reason === "prime_rejected" && f.message ? f.message : t(`printing.primeReason.${f.reason}`);
            counts.set(label, (counts.get(label) ?? 0) + 1);
        }
        return [...counts].map(([label, n]) => `${n} × ${label}`).join(" · ");
    };

    /** Which orders of the run did not ship and why: «الطلب مو مؤكد: 10021، 10034». */
    const reportLeftOut = (leftOut: LeftOut[]) => {
        if (leftOut.length === 0) return;
        const byReason = new Map<PrimeFailureReason, string[]>();
        for (const { order, reason } of leftOut) byReason.set(reason, [...(byReason.get(reason) ?? []), order.order_id]);
        toast.warning(
            t("printing.leftOutTitle", { count: leftOut.length }),
            [...byReason].map(([reason, numbers]) => `${t(`printing.primeReason.${reason}`)}: ${numbers.join(", ")}`).join(" · "),
        );
    };

    /** splitByStatusNow, or null after telling staff the check failed. */
    const checkStatusNow = async (orders: Order[]) => {
        if (orders.length === 0) return { ready: orders, leftOut: [] };
        try {
            return await splitByStatusNow(orders);
        } catch (err) {
            console.error("Dispatch status check failed:", err);
            toast.error(t("printing.statusCheckFailedTitle"), t("printing.statusCheckFailedBody"));
            return null;
        }
    };

    /** The hand-off as the API answered it, without the orders that must not ship (reportLeftOut names those). */
    const reportHandOff = (result: Extract<PrimeSendResult, { connected: true }>) => {
        if (result.sent.length + result.skipped.length + result.failed.length === 0) return;
        const skippedNote = result.skipped.length > 0 ? t("printing.primeSkippedBody", { count: result.skipped.length }) : "";
        if (result.failed.length === 0) {
            toast.success(t("printing.primeSentTitle", { count: result.sent.length }), skippedNote || undefined);
            return;
        }
        const unreachable = result.failed.filter((f) => f.reason === "prime_unreachable").length;
        if (result.sent.length === 0 && unreachable === result.failed.length) {
            toast.warning(t("printing.primeDownTitle"), t("printing.primeDownBody"));
            return;
        }
        toast.warning(
            t("printing.primePartialTitle", { sent: result.sent.length, count: result.failed.length }),
            [failureSummary(result.failed), skippedNote, t("printing.primePartialBody")].filter(Boolean).join(" · "),
        );
    };

    /**
     * Hand the run to Prime: through the API when the tenant has the link and
     * the run really ships (`viaApi`), and the Excel file for every order the
     * API did not take (or for all of them when Prime could not be reached), so
     * no parcel is ever left without a hand-off. Orders that must not ship
     * (primeMustNotShip) come back as `leftOut` and are in neither. `ok` is
     * false only when a needed Excel file failed to download.
     */
    const handOff = async (orders: Order[], filename: string, viaApi: boolean): Promise<{ ok: boolean; excel: boolean; leftOut: LeftOut[] }> => {
        let excelOrders = orders;
        let leftOut: LeftOut[] = [];
        if (viaApi && prime.connected) {
            const result = await prime.send(orders.map((o) => o.id), setPrimeProgress).catch((err: unknown) => {
                console.error("Prime send error:", err);
                return null;
            });
            if (result === null) toast.warning(t("printing.primeDownTitle"), t("printing.primeDownBody"));
            // `connected: false` means the link is off now; the Excel file covers the run as before.
            else if (result.connected) {
                const refused = new Map(result.failed.filter((f) => primeMustNotShip(f.reason)).map((f) => [f.orderId, f.reason]));
                leftOut = orders.flatMap((order) => {
                    const reason = refused.get(order.id);
                    return reason ? [{ order, reason }] : [];
                });
                const failed = result.failed.filter((f) => !refused.has(f.orderId));
                const offApi = new Set([...result.skipped, ...failed].map((f) => f.orderId));
                excelOrders = orders.filter((o) => offApi.has(o.id));
                reportHandOff({ ...result, failed });
            }
        }
        if (excelOrders.length === 0) return { ok: true, excel: false, leftOut };
        const file = await printing.downloadPrimeFile(excelOrders, filename);
        return { ok: file.success, excel: true, leftOut };
    };

    /**
     * Ship the run the ship dialog settled on: a fresh look at each order's
     * status (one cancelled meanwhile is left out and named), the labels PDF, then the hand-off
     * to Prime (API and/or Excel file; none for a shop on another company),
     * then (unless `moveToTransit` is off) the orders move to in transit, and
     * last the run is saved. The PDF goes first
     * because it is the step that can fail on the server; if it does, nothing has
     * left the app and nothing moves. The API hand-off writes no order row, so
     * the move's version check still holds. The status is looked at again right
     * before the move, since a hand-off can take minutes and an order cancelled
     * during it must stay cancelled. The run is saved after the move
     * because saving bumps each order's version. Returns true when done.
     *
     * `onMoved` gets the orders that really went out: a run can leave some behind.
     *
     * "Download files" (`moveToTransit` off) creates nothing at Prime: the
     * orders stay on the desk, so the Excel file stands in for the API.
     */
    const ship = async (
        orders: Order[],
        { moveToTransit, onMoved }: { moveToTransit: boolean; onMoved?: (ids: string[]) => void },
    ): Promise<boolean> => {
        if (orders.length === 0 || !checkPrintable(orders)) return false;
        setShipping(true);
        setLabelsFile(null);
        setPrimeProgress(null);
        try {
            // Test orders (the guide's practice orders) are printed only: they
            // never reach the courier and never move to in transit.
            const now = await checkStatusNow(orders.filter((o) => !o.is_test));
            if (!now) return false;
            reportLeftOut(now.leftOut);
            const gone = new Set(now.leftOut.map((l) => l.order.id));
            const run = orders.filter((o) => !gone.has(o.id));
            if (run.length === 0) return true;
            const real = now.ready;
            const names = runFileNames(run.length);
            setLabelsFile({ orders: run, here: false });
            if (!(await renderPdf(run, names.labels))) return false;
            setLabelsFile({ orders: run, here: true });
            const handedOff = real.length > 0 && withPrime ? await handOff(real, names.prime, moveToTransit) : { ok: true, excel: false, leftOut: [] };
            reportLeftOut(handedOff.leftOut);
            if (!handedOff.ok) {
                toast.error(t("printing.exportFailedTitle"), t("printing.exportFailedAfterPdf"));
                return false;
            }
            const refused = new Set(handedOff.leftOut.map((l) => l.order.id));
            let moved = 0;
            if (moveToTransit) {
                const before = await checkStatusNow(real.filter((o) => !refused.has(o.id)));
                if (!before) return false;
                reportLeftOut(before.leftOut);
                for (const { order } of before.leftOut) refused.add(order.id);
                if (before.ready.length > 0) {
                    const move = await bulkUpdateStatus(before.ready.map((o) => o.id), "in_transit");
                    moved = move.count;
                    onMoved?.(move.succeededIds);
                }
            }
            const shipped = run.filter((o) => !refused.has(o.id));
            if (shipped.length === 0) return true;
            if (withPrime) {
                const recorded = await printing.recordPrimeRun(shipped);
                if (!recorded) toast.warning(t("printing.exportNotRecordedTitle"), t("printing.exportNotRecordedBody"));
            } else {
                await recordRun(shipped);
            }
            const downloads = t(handedOff.excel ? "printing.handedOffBody" : withPrime ? "printing.handedOffPdfOnlyBody" : "printing.handedOffLabelsBody");
            if (!moveToTransit) toast.success(t("printing.filesOnlyTitle", { count: shipped.length }), downloads);
            else if (moved > 0) toast.success(t(withPrime ? "printing.handedOffTitle" : "printing.movedOutTitle", { count: moved }), downloads);
            else if (real.length === 0) toast.success(t("printing.practiceOnlyTitle", { count: shipped.length }), t("printing.practiceOnlyBody"));
            return true;
        } finally {
            setShipping(false);
        }
    };

    /** The Prime file of an old run again. Nothing is recorded and no order moves. */
    const primeFileAgain = async (orders: Order[]) => {
        const real = orders.filter((o) => !o.is_test);
        if (real.length === 0) return;
        const result = await printing.downloadPrimeFile(real, runFileNames(real.length).prime);
        if (!result.success) toast.error(t("printing.exportFailedTitle"), result.error);
    };

    return { pdfLoading, shipping, labelsFile, primeProgress, printLabels, downloadLabels, ship, primeFileAgain };
}
