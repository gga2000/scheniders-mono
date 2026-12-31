import { NextRequest, NextResponse } from "next/server";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { geminiRefusalResponse, spendGeminiCall } from "@/lib/gemini-budget";
import { withFailureReport } from "@/lib/job-monitor";
import { MAX_IMAGE_BYTES, validateImageUpload } from "@/lib/order-image-upload";
import { declaresTooLarge } from "@/lib/voice/declared-size";
import { goodsForCaller } from "@/lib/wholesale/goods-for-caller";
import { BILL_MAX_FILE_BYTES, BILL_READS_A_DAY } from "@/lib/wholesale/heard-bill";
import { readBill } from "@/lib/wholesale/read-bill";
import { listCatalogue } from "@/lib/wholesale/read-list";

const DAY_SECONDS = 24 * 60 * 60;
const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The photo or the PDF in the form, checked before anything is paid for. */
async function fileOf(form: FormData): Promise<{ data: Buffer; mimeType: string } | NextResponse> {
    const file = form.get("bill");
    if (!(file instanceof File)) return refuse("Nothing to read", 400);
    if (file.type === "application/pdf") {
        if (file.size > BILL_MAX_FILE_BYTES) return refuse("File too large", 413);
        const data = Buffer.from(await file.arrayBuffer());
        // Trust the bytes, not the type the browser declared.
        return data.subarray(0, 5).toString("latin1") === "%PDF-" ? { data, mimeType: "application/pdf" } : refuse("Not a PDF", 415);
    }
    const checked = validateImageUpload(file);
    return checked.ok ? { data: Buffer.from(await file.arrayBuffer()), mimeType: checked.mimeType } : refuse(checked.error, checked.status);
}

/**
 * A supplier's bill photographed or sent as a PDF: its lines come back matched
 * to the shop's goods, each with what is not sure about it. Every read is a
 * paid Gemini call, so it is metered per store per day and counted in the
 * platform's daily budget. Nothing is saved here.
 */
async function handlePOST(request: NextRequest) {
    if (declaresTooLarge(request, Math.max(MAX_IMAGE_BYTES, BILL_MAX_FILE_BYTES))) return refuse("Too large", 413);
    const caller = await requireMeteredCaller(request, {
        bucket: "wholesale-read-bill",
        limit: BILL_READS_A_DAY,
        windowSeconds: DAY_SECONDS,
        permission: "system.financials.edit",
        halfForNewTrialStores: true,
    });
    if (!caller.ok) return caller.response;

    let form: FormData;
    try {
        form = await request.formData();
    } catch {
        // Not a multipart body: the caller's mistake, not a server failure.
        return refuse("Nothing to read", 400);
    }
    try {
        const file = await fileOf(form);
        if (file instanceof NextResponse) return file;
        const goods = await goodsForCaller(request, caller.tenantId);
        if (!goods) return refuse("Wholesale is not open for this shop", 403);

        const spend = await spendGeminiCall(caller.tenantId, { newTrial: caller.newTrial });
        if (!spend.ok) return geminiRefusalResponse(spend);
        return NextResponse.json({ success: true, data: await readBill(spend.ticket, file, listCatalogue(goods)) });
    } catch (err) {
        // Log the detail; never return it. Upstream messages can carry model
        // names and key-configuration state.
        console.error("[wholesale-read-bill] could not read the bill:", err);
        return refuse("Failed to read the bill", 502);
    }
}

export const POST = withFailureReport("api/wholesale/read-bill POST", handlePOST);
