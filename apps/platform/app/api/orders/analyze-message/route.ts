import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { geminiRefusalResponse, spendGeminiCall } from "@/lib/gemini-budget";
import { withFailureReport } from "@/lib/job-monitor";
import { callerCatalogue } from "@/lib/orders/caller-catalogue";
import { MESSAGE_ORDER_MAX_CHARS } from "@/lib/orders/message-order-limits";
import { extractOrderFromMessage, MESSAGE_PRODUCTS } from "@/lib/orders/order-from-message";
import { declaresTooLarge } from "@/lib/voice/declared-size";
import { numberedForBrowser, VoiceCatalogue } from "@/lib/voice/order-from-voice";
import { VOICE_CATALOGUE_MAX_BYTES, VOICE_ORDER_DAILY_LIMIT } from "@/lib/voice/voice-order-limits";

const DAY_SECONDS = 24 * 60 * 60;
/** JSON may write one character as six bytes (\u0627). */
const MESSAGE_MAX_BYTES = MESSAGE_ORDER_MAX_CHARS * 6;

const Body = z.object({
    message: z.string().trim().min(1).max(MESSAGE_ORDER_MAX_CHARS),
    /** Only numbers the answer for the browser (numberedForBrowser); it never goes to Gemini. */
    catalogue: VoiceCatalogue,
});

/**
 * «الصق رسالة» on New Order: a copied chat in, the order's fields out. The
 * same paid read as «احجي الطلب» and the same daily allowance (one meter for
 * both), so only a member who may create orders may spend.
 */
async function handlePOST(request: NextRequest) {
    if (declaresTooLarge(request, MESSAGE_MAX_BYTES + VOICE_CATALOGUE_MAX_BYTES)) {
        return NextResponse.json({ error: "Message too long" }, { status: 413 });
    }

    const caller = await requireMeteredCaller(request, {
        bucket: "analyze-voice",
        limit: VOICE_ORDER_DAILY_LIMIT,
        windowSeconds: DAY_SECONDS,
        permission: "orders.create",
        halfForNewTrialStores: true,
    });
    if (!caller.ok) return caller.response;

    let json: unknown;
    try {
        json = await request.json();
    } catch {
        // Not JSON: the caller's mistake, not a server failure.
        return NextResponse.json({ error: "No message" }, { status: 400 });
    }
    const body = Body.safeParse(json);
    if (!body.success) return NextResponse.json({ error: "No message, or too long" }, { status: 400 });

    const catalogue = await callerCatalogue(request, caller.tenantId, "analyze-message");

    const spend = await spendGeminiCall(caller.tenantId, { newTrial: caller.newTrial });
    if (!spend.ok) return geminiRefusalResponse(spend);

    try {
        const read = await extractOrderFromMessage(spend.ticket, body.data.message, catalogue.map((line) => line.label));
        return NextResponse.json({ success: true, data: numberedForBrowser(read, catalogue, body.data.catalogue, MESSAGE_PRODUCTS) });
    } catch (err) {
        // Log the detail; never return it. Upstream messages can carry model
        // names and key-configuration state.
        console.error("[analyze-message] Gemini read failed:", err);
        return NextResponse.json({ error: "Failed to read the message" }, { status: 502 });
    }
}

export const POST = withFailureReport("api/orders/analyze-message POST", handlePOST);
