import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { statementPaidAt } from "@/lib/delivery-import/paid-at";
import { doorPricePatch } from "@/lib/orders/order-total";
import { isStatementLimitError, planLimitBody } from "@/lib/plan-allowance";

const MAX_ROWS = 2000;
const note = z.string().max(2000);

// The parsed receipt is stored whole as raw_data, so unknown row fields are kept.
const pdfRowSchema = z.looseObject({
    rowNumber: z.number().int(),
    shipmentNumber: z.string().optional(),
    phone: z.string().optional(),
    shipmentAmount: z.number(),
    deliveryFee: z.number().optional(),
    netToMerchant: z.number().optional(),
    status: z.string().optional(),
    itemCount: z.number().optional(),
    notes: z.string().optional(),
});

const confirmSchema = z.object({
    filename: z.string().max(255).optional(),
    parsedPDF: z.looseObject({
        header: z.looseObject({
            receiptNumber: z.string().trim().min(1).max(100),
            paymentDate: z.string().max(100).optional(),
            receivingAgent: z.string().max(200).optional(),
        }),
        rows: z.array(pdfRowSchema).max(MAX_ROWS),
        footerTotal: z.number().optional(),
    }),
    confirmedItems: z.array(z.object({
        pdfRowNumber: z.number().int(),
        orderId: z.uuid(),
        matchCategory: z.string().max(50),
        matchDetails: note,
        resolutionAction: z.enum([
            "process_with_pdf_price",
            "process_with_system_price",
            "force_deliver",
            "acknowledge_refund",
            "mark_refund_delivered",
            "mark_refund_failed",
            "skip",
        ]).optional(),
        resolutionNote: note.optional(),
    })).max(MAX_ROWS),
    skippedItems: z.array(z.object({
        pdfRowNumber: z.number().int(),
        orderId: z.uuid().nullable(),
        matchCategory: z.string().max(50),
        matchDetails: note,
    })).max(MAX_ROWS).optional(),
});

/** The order fields an import may overwrite, read before it writes them (for the undo). */
const SNAPSHOT_COLUMNS =
    "id, status, price, discount_amount, needs_attention, attention_reasons, delivery_note, items, created_at, delivered_at, delivery_fee, payment_status, is_return, is_replacement, is_gift, payer";
type OrderSnapshot = {
    id: string;
    status: string;
    price: number | null;
    discount_amount: number | null;
    needs_attention: boolean | null;
    attention_reasons: string[] | null;
    delivery_note: string | null;
    created_at: string;
    delivered_at: string | null;
    items: { price: number; quantity: number }[] | null;
    delivery_fee: number | null;
    payment_status: string | null;
    is_return: boolean | null;
    is_replacement: boolean | null;
    is_gift: boolean | null;
    payer: string | null;
};

/**
 * POST /api/delivery-import/confirm
 *
 * Confirm a delivery import: create audit records and update order statuses to "delivered".
 * Each order's current status and fields are read here, never taken from the browser, and
 * kept on its audit row so the import can be undone. A receipt already imported (and not
 * undone) is refused. Individual failures don't roll back the entire import.
 */
async function handlePOST(request: NextRequest) {
    try {
        // Tenant admins only; the tenant is the caller's verified active tenant.
        const caller = await requireRequestCaller(request, "tenant-admin");
        if (!caller.ok) return caller.response;

        const parsedBody = confirmSchema.safeParse(await request.json().catch(() => null));
        if (!parsedBody.success) {
            return NextResponse.json(
                { success: false, error: `Invalid import: ${parsedBody.error.issues[0]?.message ?? "bad body"}` },
                { status: 400 }
            );
        }
        const { parsedPDF, confirmedItems, skippedItems, filename } = parsedBody.data;

        const supabaseAdmin = createSupabaseServiceClient();

        // The orders as they are now, in the caller's store only.
        const orderIds = [...new Set(confirmedItems.map((i) => i.orderId))];
        const current = new Map<string, OrderSnapshot>();
        for (let i = 0; i < orderIds.length; i += 500) {
            const { data: rows, error: readError } = await supabaseAdmin
                .from("orders")
                .select(SNAPSHOT_COLUMNS)
                .eq("tenant_id", caller.tenantId)
                .in("id", orderIds.slice(i, i + 500));
            if (readError) {
                return NextResponse.json({ success: false, error: `Failed to read orders: ${readError.message}` }, { status: 500 });
            }
            for (const r of (rows ?? []) as OrderSnapshot[]) current.set(r.id, r);
        }

        const paidOn = statementPaidAt(parsedPDF.header.paymentDate);

        // 1. Create the delivery_imports audit record
        const { data: importRecord, error: importError } = await supabaseAdmin
            .from("delivery_imports")
            .insert(
                {
                    tenant_id: caller.tenantId,
                    receipt_number: parsedPDF.header.receiptNumber,
                    // The header is Baghdad time: written raw it moved a late evening payment to the next day.
                    payment_date: paidOn ?? new Date().toISOString(),
                    receiving_agent: parsedPDF.header.receivingAgent,
                    total_orders: parsedPDF.rows.length,
                    total_amount: parsedPDF.footerTotal,
                    status: "confirmed",
                    imported_by: caller.userId,
                    confirmed_by: caller.userId,
                    confirmed_at: new Date().toISOString(),
                    pdf_filename: filename,
                    raw_data: parsedPDF,
                }
            )
            .select()
            .single();

        if (importError?.code === "23505") {
            return NextResponse.json(
                { success: false, error: `Receipt ${parsedPDF.header.receiptNumber} was already imported. Undo that import first to import it again.` },
                { status: 409 }
            );
        }
        // Start's 4 statements a month ran out since the upload was checked.
        if (isStatementLimitError(importError)) {
            const limit = Number(importError?.details) || 0;
            return NextResponse.json(planLimitBody("prime_statements", limit, limit), { status: 403 });
        }
        if (importError || !importRecord) {
            return NextResponse.json(
                {
                    success: false,
                    error: `Failed to create import record: ${importError?.message || "unknown"}`,
                },
                { status: 500 }
            );
        }

        // 2. Work out every order's change and its undo data before writing
        // anything. Every audit row carries the caller's tenant:
        // delivery_import_items is tenant-scoped by RLS (NEW-P1-13).
        const errors: string[] = [];
        type AuditRow = {
            tenant_id: string;
            import_id: string;
            order_id: string | null;
            pdf_row_number: number;
            pdf_shipment_number?: string;
            pdf_phone?: string;
            pdf_amount?: number;
            pdf_delivery_fee?: number;
            pdf_net_amount?: number;
            pdf_status?: string;
            pdf_item_count?: number;
            pdf_notes?: string;
            match_category: string;
            match_details: Record<string, unknown>;
            action: "confirmed" | "failed" | "skipped";
            previous_status: string | null;
            new_status: string | null;
            previous_values: Record<string, unknown> | null;
        };
        const auditRow = (
            row: { pdfRowNumber: number; orderId: string | null; matchCategory: string },
            fields: Pick<AuditRow, "match_details" | "action" | "previous_status" | "new_status" | "previous_values">,
        ): AuditRow => {
            const pdfRow = parsedPDF.rows.find((r) => r.rowNumber === row.pdfRowNumber);
            return {
                tenant_id: caller.tenantId,
                import_id: importRecord.id,
                order_id: row.orderId,
                pdf_row_number: row.pdfRowNumber,
                pdf_shipment_number: pdfRow?.shipmentNumber,
                pdf_phone: pdfRow?.phone,
                pdf_amount: pdfRow?.shipmentAmount,
                pdf_delivery_fee: pdfRow?.deliveryFee,
                pdf_net_amount: pdfRow?.netToMerchant,
                pdf_status: pdfRow?.status,
                pdf_item_count: pdfRow?.itemCount,
                pdf_notes: pdfRow?.notes,
                match_category: row.matchCategory,
                ...fields,
            };
        };
        const failedRow = (item: (typeof confirmedItems)[number], msg: string): AuditRow =>
            auditRow(item, {
                match_details: { details: item.matchDetails, resolutionAction: item.resolutionAction, error: msg },
                action: "failed",
                previous_status: current.get(item.orderId)?.status ?? null,
                new_status: null,
                previous_values: null,
            });

        type Planned = { item: (typeof confirmedItems)[number]; previousStatus: string; orderUpdate: Record<string, unknown> | null };
        const planned: Planned[] = [];
        const auditRows: AuditRow[] = [];
        let failedCount = 0;

        for (const item of confirmedItems) {
            const pdfRow = parsedPDF.rows.find((r) => r.rowNumber === item.pdfRowNumber);
            const resAction = item.resolutionAction;
            const before = current.get(item.orderId);
            if (!before) {
                failedCount++;
                errors.push(`Row #${item.pdfRowNumber}: order not found in this store`);
                auditRows.push(failedRow(item, "order not found in this store"));
                continue;
            }
            const previousStatus = before.status;

            // An order already delivered keeps its sale day (orders_stamp_delivered_at);
            // one still open was delivered by the day the courier paid for it, not on
            // the day the shop reads the statement in. A
            // completed order stays completed: moving it back to delivered moved
            // its revenue into another month (audit R3-1).
            const deliveredStatus = previousStatus === "completed" ? "completed" : "delivered";
            const orderUpdate: Record<string, unknown> = {};

            const deliveryNotes: string[] = [];
            const attentionReasons: string[] = [];
            let newStatus = deliveredStatus;

            if (resAction === "mark_refund_delivered") {
                newStatus = "refund_delivered";
                orderUpdate.status = "refund_delivered";
                deliveryNotes.push(`Refund delivered via delivery import: ${pdfRow?.netToMerchant?.toLocaleString("en-US")} IQD`);
            } else if (resAction === "mark_refund_failed") {
                newStatus = "refund_failed";
                orderUpdate.status = "refund_failed";
                deliveryNotes.push(`Refund failed via delivery import: ${pdfRow?.netToMerchant?.toLocaleString("en-US")} IQD`);
                attentionReasons.push("refund_failed");
            } else if (resAction === "acknowledge_refund") {
                newStatus = previousStatus;
                deliveryNotes.push(`Refund acknowledged: ${pdfRow?.netToMerchant?.toLocaleString("en-US")} IQD`);
            } else if (resAction === "process_with_pdf_price" && pdfRow) {
                // The amount comes from the receipt row itself, which is stored as raw_data.
                // It is the cash at the door, so the order's price is that less its delivery fee.
                const money = doorPricePatch(before, pdfRow.shipmentAmount);
                if (!money) {
                    const msg = "the statement amount cannot be this order's price; process it with the system price";
                    failedCount++;
                    errors.push(`Row #${item.pdfRowNumber}: ${msg}`);
                    auditRows.push(failedRow(item, msg));
                    continue;
                }
                Object.assign(orderUpdate, money);
                orderUpdate.status = deliveredStatus;
                deliveryNotes.push(`Price updated from delivery PDF: ${money.price.toLocaleString("en-US")} IQD`);
                attentionReasons.push(`delivery_price_changed`);
            } else if (resAction === "force_deliver") {
                orderUpdate.status = deliveredStatus;
                deliveryNotes.push(`Force delivered (was: ${previousStatus})`);
                attentionReasons.push(`delivery_force_delivered`);
            } else {
                orderUpdate.status = deliveredStatus;
            }

            if (paidOn !== null && paidOn > before.created_at) {
                if (orderUpdate.status === "refund_delivered") orderUpdate.refund_paid_at = paidOn;
                else if (orderUpdate.status === "delivered" && previousStatus !== "delivered") orderUpdate.delivered_at = paidOn;
            }

            if (item.resolutionNote) {
                deliveryNotes.push(item.resolutionNote);
            }

            if (item.matchCategory !== "clean" && item.matchCategory !== "reorder") {
                attentionReasons.push(`delivery_${item.matchCategory}`);
                if (!deliveryNotes.length) {
                    deliveryNotes.push(item.matchDetails);
                }
            }

            if (attentionReasons.length > 0) {
                orderUpdate.needs_attention = true;
                orderUpdate.attention_reasons = attentionReasons;
            }

            if (deliveryNotes.length > 0) {
                orderUpdate.delivery_note = deliveryNotes.join(" | ");
            }

            let previousValues: Record<string, unknown> | null = null;
            if (resAction !== "acknowledge_refund") {
                previousValues = Object.fromEntries(
                    Object.keys(orderUpdate).map((key) => [key, before[key as keyof OrderSnapshot] ?? null]),
                );
                // The undo matches on status; an update that left it unchanged still records it.
                previousValues.status = previousStatus;
            }

            planned.push({ item, previousStatus, orderUpdate: resAction === "acknowledge_refund" ? null : orderUpdate });
            auditRows.push(auditRow(item, {
                match_details: { details: item.matchDetails, resolutionAction: resAction, resolutionNote: item.resolutionNote },
                action: "confirmed",
                previous_status: previousStatus,
                new_status: newStatus,
                previous_values: previousValues,
            }));
        }
        for (const item of skippedItems ?? []) {
            auditRows.push(auditRow(item, {
                match_details: { details: item.matchDetails },
                action: "skipped",
                previous_status: null,
                new_status: null,
                previous_values: null,
            }));
        }

        // 3. The undo data goes in BEFORE any order changes: rollback_delivery_import
        // restores from these rows only. If they cannot be saved, nothing has been
        // touched yet, so the import is withdrawn and the receipt can be confirmed again.
        // An order that is then never written (a failed update, or the function
        // stopped midway) is restored to the values it still has, which changes nothing.
        for (let i = 0; i < auditRows.length; i += 500) {
            const { error: insertError } = await supabaseAdmin
                .from("delivery_import_items")
                .insert(auditRows.slice(i, i + 500));
            if (insertError) {
                const { error: withdrawError } = await supabaseAdmin
                    .from("delivery_imports")
                    .delete()
                    .eq("id", importRecord.id)
                    .eq("tenant_id", caller.tenantId);
                throw new Error(
                    `Import not applied: its undo data could not be saved (${insertError.message})` +
                    (withdrawError ? `; the empty import ${importRecord.id} could not be withdrawn (${withdrawError.message})` : ""),
                );
            }
        }

        // 4. Write the orders, a few at a time so a large receipt does not flood
        // the database. Only an order nobody changed since it was read above moves.
        let processedCount = 0;
        const UPDATE_CONCURRENCY = 20;
        const writeOrder = async ({ item, previousStatus, orderUpdate }: Planned) => {
            if (!orderUpdate) return;
            const { data: moved, error: updateError } = await supabaseAdmin
                .from("orders")
                .update(orderUpdate)
                .eq("id", item.orderId)
                .eq("tenant_id", caller.tenantId)
                .eq("status", previousStatus)
                .select("id");
            if (updateError) throw new Error(updateError.message);
            if (!moved || moved.length === 0) throw new Error("order changed while importing; match the receipt again");
        };
        for (let i = 0; i < planned.length; i += UPDATE_CONCURRENCY) {
            const batch = planned.slice(i, i + UPDATE_CONCURRENCY);
            const results = await Promise.allSettled(batch.map(writeOrder));
            for (let j = 0; j < results.length; j++) {
                const result = results[j];
                const { item } = batch[j];
                if (result.status === "fulfilled") {
                    processedCount++;
                    continue;
                }
                failedCount++;
                const msg = result.reason instanceof Error ? result.reason.message : "Unknown error";
                errors.push(`Row #${item.pdfRowNumber}: ${msg}`);
                console.error(`[DeliveryImport] Failed to update order for row #${item.pdfRowNumber}:`, msg);
                // Its audit row said "confirmed"; the order did not move, so say so.
                const failed = failedRow(item, msg);
                const { error: markError } = await supabaseAdmin
                    .from("delivery_import_items")
                    .update({
                        action: failed.action,
                        match_details: failed.match_details,
                        new_status: null,
                        previous_values: null,
                    })
                    .eq("import_id", importRecord.id)
                    .eq("tenant_id", caller.tenantId)
                    .eq("pdf_row_number", item.pdfRowNumber);
                if (markError) errors.push(`Row #${item.pdfRowNumber}: its history still reads confirmed (${markError.message}).`);
            }
        }

        // 5. Update import record with final counts
        const skippedCount = (skippedItems?.length || 0);
        const { error: countsError } = await supabaseAdmin
            .from("delivery_imports")
            .update({
                processed_count: processedCount,
                skipped_count: skippedCount,
                failed_count: failedCount,
            })
            .eq("id", importRecord.id);
        // The orders are done; only the history counts are off. Say so, don't fail the import.
        if (countsError) errors.push(`Import counts were not saved (${countsError.message}).`);

        return NextResponse.json({
            success: true,
            data: {
                importId: importRecord.id,
                processed: processedCount,
                failed: failedCount,
                skipped: skippedCount,
                errors,
            },
        });
    } catch (error) {
        console.error("Delivery import confirm error:", error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : "Failed to confirm import",
            },
            { status: 500 }
        );
    }
}

export const POST = withFailureReport("api/delivery-import/confirm POST", handlePOST);
