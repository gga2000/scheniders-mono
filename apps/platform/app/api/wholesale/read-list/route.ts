import { NextRequest, NextResponse } from "next/server";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { geminiRefusalResponse, spendGeminiCall } from "@/lib/gemini-budget";
import { withFailureReport } from "@/lib/job-monitor";
import { MAX_IMAGE_BYTES, validateImageUpload } from "@/lib/order-image-upload";
import { voiceKind } from "@/lib/support/voice";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { declaresTooLarge } from "@/lib/voice/declared-size";
import { recordingLength, tooLong } from "@/lib/voice/recording-length";
import { LIST_MAX_AUDIO_BYTES, LIST_MAX_CHARS, LIST_MAX_SECONDS, LIST_READS_A_DAY } from "@/lib/wholesale/heard-list";
import { listCatalogue, readList, type ListSource } from "@/lib/wholesale/read-list";
import { goodsSchema, type Good } from "@/lib/wholesale/schemas";

const DAY_SECONDS = 24 * 60 * 60;
/** What a form adds around its one file. */
const FORM_ROOM = 64 * 1024;

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The recording, photo or message in the form, checked before anything is paid for. */
async function sourceOf(form: FormData): Promise<ListSource | NextResponse> {
    const message = form.get("message");
    if (typeof message === "string") {
        const text = message.trim();
        if (!text) return refuse("No message", 400);
        return text.length > LIST_MAX_CHARS ? refuse("Message too long", 413) : { kind: "message", text };
    }
    const image = form.get("image");
    if (image instanceof File) {
        const checked = validateImageUpload(image);
        if (!checked.ok) return refuse(checked.error, checked.status);
        return { kind: "photo", data: Buffer.from(await image.arrayBuffer()), mimeType: checked.mimeType };
    }
    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size === 0) return refuse("Nothing to read", 400);
    if (audio.size > LIST_MAX_AUDIO_BYTES) return refuse("Recording too long", 413);
    // Trust the bytes, not the type the browser declared.
    const data = Buffer.from(await audio.arrayBuffer());
    const kind = voiceKind(data);
    if (!kind) return refuse("Not a recording", 415);
    // Gemini bills a listen by its length, not its size: measured before paying.
    if (tooLong(await recordingLength(data, kind), LIST_MAX_SECONDS)) return refuse("Recording too long", 413);
    return { kind: "voice", data, mimeType: kind.contentType };
}

/**
 * The goods the list is matched to, read as the caller: wholesale_goods itself
 * refuses who may not see the shop's money, and a shop without wholesale. Null
 * when it refused.
 */
async function goodsOf(request: NextRequest, tenantId: string): Promise<Good[] | null> {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data, error } = await createSupabaseServerClientWithToken(token).rpc("wholesale_goods", { p_tenant_id: tenantId });
    if (error?.code === "42501") return null;
    if (error) throw error;
    return goodsSchema.parse(data).items;
}

/**
 * A wholesale list said out loud, photographed or pasted: its lines come back
 * matched to the shop's goods, each with what is not sure about it. Every read
 * is a paid Gemini call, so it is metered per store per day and counted in the
 * platform's daily budget. Nothing is saved here.
 */
async function handlePOST(request: NextRequest) {
    if (declaresTooLarge(request, Math.max(MAX_IMAGE_BYTES, LIST_MAX_AUDIO_BYTES) + FORM_ROOM)) return refuse("Too large", 413);
    const caller = await requireMeteredCaller(request, {
        bucket: "wholesale-read-list",
        limit: LIST_READS_A_DAY,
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
        const source = await sourceOf(form);
        if (source instanceof NextResponse) return source;
        const goods = await goodsOf(request, caller.tenantId);
        if (!goods) return refuse("Wholesale is not open for this shop", 403);

        const spend = await spendGeminiCall(caller.tenantId, { newTrial: caller.newTrial });
        if (!spend.ok) return geminiRefusalResponse(spend);
        return NextResponse.json({ success: true, data: await readList(spend.ticket, source, listCatalogue(goods)) });
    } catch (err) {
        // Log the detail; never return it. Upstream messages can carry model
        // names and key-configuration state.
        console.error("[wholesale-read-list] could not read the list:", err);
        return refuse("Failed to read the list", 502);
    }
}

export const POST = withFailureReport("api/wholesale/read-list POST", handlePOST);
