import { NextRequest, NextResponse } from "next/server";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { geminiRefusalResponse, spendGeminiCall } from "@/lib/gemini-budget";
import { withFailureReport } from "@/lib/job-monitor";
import { voiceKind } from "@/lib/support/voice";
import { declaresTooLarge } from "@/lib/voice/declared-size";
import { extractOrderFromVoice, VoiceCatalogue } from "@/lib/voice/order-from-voice";
import { recordingLength, tooLong } from "@/lib/voice/recording-length";
import {
    VOICE_CATALOGUE_MAX_BYTES,
    VOICE_ORDER_DAILY_LIMIT,
    VOICE_ORDER_MAX_BYTES,
    VOICE_ORDER_MAX_SECONDS,
} from "@/lib/voice/voice-order-limits";

const DAY_SECONDS = 24 * 60 * 60;

/** The product list the form sent, as JSON text; anything malformed counts as none. */
function catalogueOf(form: FormData): string[] {
    const raw = form.get("catalogue");
    if (typeof raw !== "string") return [];
    try {
        return VoiceCatalogue.parse(JSON.parse(raw));
    } catch {
        // Not JSON: the recording is still worth reading without products.
        return [];
    }
}

/**
 * «احجي الطلب» on New Order: one recording (and the shop's product names, so
 * products said can be picked) in, the order's fields out. Each call is a
 * paid Gemini listen, so it is metered per store per day (half for a trial
 * store in its first day), counted in the platform's daily Gemini budget,
 * and, like the screenshot reader, only a member who may create orders may
 * spend.
 */
async function handlePOST(request: NextRequest) {
    // Refused unread, before the meter is charged: parsing the form would read
    // the whole body into memory first.
    if (declaresTooLarge(request, VOICE_ORDER_MAX_BYTES + VOICE_CATALOGUE_MAX_BYTES)) {
        return NextResponse.json({ error: "Recording too long" }, { status: 413 });
    }

    const caller = await requireMeteredCaller(request, {
        bucket: "analyze-voice",
        limit: VOICE_ORDER_DAILY_LIMIT,
        windowSeconds: DAY_SECONDS,
        permission: "orders.create",
        halfForNewTrialStores: true,
    });
    if (!caller.ok) return caller.response;

    let form: FormData;
    try {
        form = await request.formData();
    } catch {
        // Not a multipart body: the caller's mistake, not a server failure.
        return NextResponse.json({ error: "No recording" }, { status: 400 });
    }
    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size === 0) {
        return NextResponse.json({ error: "No recording" }, { status: 400 });
    }
    if (audio.size > VOICE_ORDER_MAX_BYTES) {
        return NextResponse.json({ error: "Recording too long" }, { status: 413 });
    }

    // Trust the bytes, not the type the browser declared.
    const bytes = Buffer.from(await audio.arrayBuffer());
    const kind = voiceKind(bytes);
    if (!kind) {
        return NextResponse.json({ error: "Not a recording" }, { status: 415 });
    }
    // Gemini bills a listen by its length, not its size: a file at a very
    // low bit rate fits hours into the size cap. Measure before paying.
    let seconds: number;
    try {
        seconds = await recordingLength(bytes, kind);
    } catch (err) {
        console.error("[analyze-voice] could not measure the recording:", err);
        return NextResponse.json({ error: "Failed to read the recording" }, { status: 502 });
    }
    if (tooLong(seconds, VOICE_ORDER_MAX_SECONDS)) {
        return NextResponse.json({ error: "Recording too long" }, { status: 413 });
    }

    const spend = await spendGeminiCall(caller.tenantId, { newTrial: caller.newTrial });
    if (!spend.ok) return geminiRefusalResponse(spend);

    try {
        const data = await extractOrderFromVoice(spend.ticket, bytes, kind.contentType, catalogueOf(form));
        return NextResponse.json({ success: true, data });
    } catch (err) {
        // Log the detail; never return it. Upstream messages can carry model
        // names and key-configuration state.
        console.error("[analyze-voice] Gemini listen failed:", err);
        return NextResponse.json({ error: "Failed to read the recording" }, { status: 502 });
    }
}

export const POST = withFailureReport("api/orders/analyze-voice POST", handlePOST);
