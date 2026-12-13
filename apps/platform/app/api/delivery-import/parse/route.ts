import { NextRequest, NextResponse } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { parsePrimeDeliveryPDF } from "@/lib/delivery-import/pdf-parser";
import { withFailureReport } from "@/lib/job-monitor";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { allowanceUsedUp, planLimitBody, readPlanAllowance } from "@/lib/plan-allowance";

export const runtime = "nodejs";

/**
 * POST /api/delivery-import/parse
 *
 * Upload and parse a Prime delivery company PDF.
 * Accepts multipart/form-data with a "file" field.
 * Returns structured ParsedDeliveryPDF data (does NOT modify any DB data).
 */
async function handlePOST(request: NextRequest) {
    try {
        // Tenant admins only; the tenant is the caller's verified active tenant.
        const caller = await requireRequestCaller(request, "tenant-admin");
        if (!caller.ok) return caller.response;

        // Start imports 4 statements a month (prime.statements): said here,
        // at the upload, so nobody reviews a statement they cannot import.
        // The import itself is refused by the database too (trg_plan_statement_limit).
        const statements = await readPlanAllowance(createSupabaseServiceClient(), caller.tenantId, "prime_statements");
        if (!statements.ok) {
            console.error(`[delivery-import] statements could not be counted: ${statements.error}`);
            return NextResponse.json({ success: false, error: "Could not check this month's statements. Try again." }, { status: 503 });
        }
        const { used, limit } = statements.allowance;
        if (limit !== null && allowanceUsedUp(statements.allowance)) {
            return NextResponse.json(planLimitBody("prime_statements", used, limit), { status: 403 });
        }

        // Parse multipart form data
        const formData = await request.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            return NextResponse.json(
                { success: false, error: "No file provided" },
                { status: 400 }
            );
        }

        if (!file.name.toLowerCase().endsWith(".pdf")) {
            return NextResponse.json(
                { success: false, error: "File must be a PDF" },
                { status: 400 }
            );
        }

        // Convert to buffer and parse
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const parsed = await parsePrimeDeliveryPDF(buffer);

        return NextResponse.json({
            success: true,
            data: parsed,
            filename: file.name,
        });
    } catch (error) {
        console.error("Delivery import parse error:", error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : "Failed to parse PDF",
            },
            { status: 500 }
        );
    }
}

export const POST = withFailureReport("api/delivery-import/parse POST", handlePOST);
