import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { geminiRefusalResponse, spendGeminiCall } from "@/lib/gemini-budget";
import { withFailureReport } from "@/lib/job-monitor";
import { voiceKind } from "@/lib/support/voice";
import { declaresTooLarge } from "@/lib/voice/declared-size";
import { transcribeVoice } from "@/lib/voice/transcribe-voice";
import { recordingLength, tooLong } from "@/lib/voice/recording-length";
import type { RecordingMeasure } from "@/lib/voice/recording-seconds";
import {
    VOICE_TYPING_DAILY_LIMIT,
    VOICE_TYPING_DAILY_LIMIT_PER_MEMBER,
    VOICE_TYPING_MAX_BYTES,
    VOICE_TYPING_MAX_SECONDS,
} from "@/lib/voice/voice-typing-limits";

const DAY_SECONDS = 24 * 60 * 60;

const Language = z.enum(["ar", "en"]).catch("ar");

/**
 * The text-box mic where the browser has no free speech service (Brave,
 * Firefox, Opera): one short recording in, its words out. Each call is a paid
 * Gemini listen, so it is metered per store per day (half for a trial store
 * in its first day) and counted in the platform's daily Gemini budget. Any
 * member of the store may use it: it only types into a box they could type
 * into anyway. Each member has their own share of the store's day, so one
 * member cannot use it all up.
 */
async function handlePOST(request: NextRequest) {
    // Refused unread, before the meter is charged: parsing the form would read
    // the whole body into memory first.
    if (declaresTooLarge(request, VOICE_TYPING_MAX_BYTES)) {
        return NextResponse.json({ error: "Recording too long" }, { status: 413 });
    }

    const caller = await requireMeteredCaller(request, {
        bucket: "voice-transcribe",
        limit: VOICE_TYPING_DAILY_LIMIT,
        windowSeconds: DAY_SECONDS,
        perUserLimit: VOICE_TYPING_DAILY_LIMIT_PER_MEMBER,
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
    if (audio.size > VOICE_TYPING_MAX_BYTES) {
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
    let length: RecordingMeasure;
    try {
        length = await recordingLength(bytes, kind);
    } catch (err) {
        console.error("[voice-transcribe] could not measure the recording:", err);
        return NextResponse.json({ error: "Failed to read the recording" }, { status: 502 });
    }
    // Also refused when the file's own timeline runs far past its sound (audit N-06).
    if (tooLong(length, VOICE_TYPING_MAX_SECONDS)) {
        console.warn(`[voice-transcribe] refused a recording of ${length.seconds.toFixed(1)} s stating ${length.statedSeconds?.toFixed(1) ?? "no"} s`);
        return NextResponse.json({ error: "Recording too long" }, { status: 413 });
    }

    const spend = await spendGeminiCall(caller.tenantId, { newTrial: caller.newTrial });
    if (!spend.ok) return geminiRefusalResponse(spend);

    try {
        const text = await transcribeVoice(spend.ticket, bytes, kind.contentType, Language.parse(form.get("lang")));
        return NextResponse.json({ success: true, text });
    } catch (err) {
        // Log the detail; never return it. Upstream messages can carry model
        // names and key-configuration state.
        console.error("[voice-transcribe] Gemini listen failed:", err);
        return NextResponse.json({ error: "Failed to read the recording" }, { status: 502 });
    }
}

export const POST = withFailureReport("api/voice/transcribe POST", handlePOST);
