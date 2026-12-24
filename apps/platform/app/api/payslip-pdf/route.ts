import { NextRequest, NextResponse } from "next/server";
import { ACCOUNT_CHECK_FAILED, requireAdminOverUser } from "@/lib/auth/require-action-caller";
import { renderPdf } from "@/lib/pdf-browser";
import { buildPayslipHTML } from "@/lib/payslip-html";
import { payslipRequestSchema } from "@/lib/payslip-schema";
import { withFailureReport } from "@/lib/job-monitor";
import { billingLockRefusal } from "@/lib/billing/lock-refusal";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { SHOP_IDENTITY_COLUMNS, shopIdentityFromRow, type ShopIdentityRow } from "@scheniders/shared";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Payslips one store may render in an hour: a big team, printed twice. */
const PAYSLIPS_PER_HOUR = 120;

async function handlePOST(req: NextRequest) {
    try {
        const authHeader = req.headers.get("Authorization");
        const token = authHeader?.replace("Bearer ", "");
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const parsed = payslipRequestSchema.safeParse(await req.json());
        if (!parsed.success) return NextResponse.json({ error: "Invalid payslip data" }, { status: 400 });
        const data = parsed.data;

        // Payslips are payroll: only an admin of the caller's active store, for a member of that
        // store. Checked before launching Chrome so nobody else can spend a render.
        const auth = await requireAdminOverUser(token, data.record.employee_id);
        if (!auth.ok) {
            const status = auth.error === "Unauthorized" ? 401 : auth.error === ACCOUNT_CHECK_FAILED ? 503 : 403;
            return NextResponse.json({ error: auth.error }, { status });
        }

        // Salaries are locked while the store's bill is unpaid (Fermi A1).
        const locked = await billingLockRefusal(auth.tenantId);
        if (locked) return locked;

        // Each render starts a whole Chrome, and anyone who signs up is the
        // admin of a store: capped per store like the labels, closed when the
        // limiter is down.
        const meter = await consumeRateLimit(`payslip-pdf:${auth.tenantId}`, PAYSLIPS_PER_HOUR, 3600);
        if (meter.error) {
            console.error(`[payslip-pdf] rate limiter unavailable: ${meter.error}`);
            return NextResponse.json({ error: "Busy right now. Try again in a minute." }, { status: 503 });
        }
        if (!meter.allowed) {
            return NextResponse.json(
                { error: `Too many requests. Try again in ${meter.retryAfterSeconds}s.` },
                { status: 429, headers: rateLimitHeaders(meter, PAYSLIPS_PER_HOUR) },
            );
        }

        const { data: tenant, error: tenantError } = await createSupabaseServiceClient()
            .from("tenants")
            .select(SHOP_IDENTITY_COLUMNS)
            .eq("id", auth.tenantId)
            .maybeSingle();
        if (tenantError) throw new Error(tenantError.message);
        const html = buildPayslipHTML(data, shopIdentityFromRow(tenant as ShopIdentityRow | null).name);

        const pdf = await renderPdf(html, async (page) => {
            // Let webfont shaping settle before printing (Google Fonts → Almarai/Markazi/Manrope).
            await new Promise(r => setTimeout(r, 250));
            return page.pdf({
                format: "A4",
                printBackground: true,
                preferCSSPageSize: true,
                margin: { top: 0, right: 0, bottom: 0, left: 0 },
            });
        });

        return new NextResponse(new Uint8Array(pdf), {
            status: 200,
            headers: {
                "Content-Type": "application/pdf",
                "Cache-Control": "no-store",
            },
        });
    } catch (err) {
        console.error("[payslip-pdf]", err);
        return NextResponse.json({ error: "Failed to generate payslip PDF" }, { status: 500 });
    }
}

export const POST = withFailureReport("api/payslip-pdf POST", handlePOST);
