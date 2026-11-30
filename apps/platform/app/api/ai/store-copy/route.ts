import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { anthropicRefusalResponse, spendAnthropicCall } from "@/lib/anthropic-budget";
import { PERMISSIONS } from "@/lib/permissions";
import { ANTHROPIC_MESSAGES_URL } from "@/lib/anthropic-api";
import { buildStoreCopyMessages, parseStoreCopy, STORE_COPY_SCHEMA } from "@/lib/store-copy";
import { resolveContentPack } from "@/lib/store-templates/content-packs";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

// Raw fetch rather than the Anthropic SDK, matching the two AI routes this
// app already has (ai/product-copy, customers/ai-summary) — one way of
// calling Anthropic here, no new dependency for a third caller.
const bodySchema = z.object({
    business_name: z.string().trim().min(1).max(120),
    sells: z.string().trim().min(3).max(600),
    pack_id: z.string().trim().max(40).optional(),
});

/** The slice of the Messages API reply this route reads. */
const anthropicMessageSchema = z.object({
    content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});

async function handlePOST(request: NextRequest): Promise<NextResponse> {
    // Paid Anthropic call: store members only, capped per store per hour.
    const caller = await requireMeteredCaller(request, {
        bucket: "ai-store-copy",
        limit: 20,
        windowSeconds: 3600,
        // Store setup copy: whoever may change the store settings.
        permission: PERMISSIONS.ACCESS_SETTINGS,
        // Store setup is locked while the store's bill is unpaid (Fermi A1).
        refuseWhileLocked: true,
    });
    if (!caller.ok) return caller.response;

    let raw: unknown;
    try {
        raw = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
        return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        return NextResponse.json({ error: "Anthropic API key not configured" }, { status: 500 });
    }

    const pack = resolveContentPack(parsed.data.pack_id);

    // One call from the platform's Claude day (lib/anthropic-budget), spent
    // only for a request that will be sent; fails closed.
    const spend = await spendAnthropicCall(caller.tenantId);
    if (!spend.ok) return anthropicRefusalResponse(spend);

    let res: Response;
    try {
        res = await fetch(ANTHROPIC_MESSAGES_URL, {
            method: "POST",
            // A long copy takes tens of seconds; never hang the function.
            signal: AbortSignal.timeout(60_000),
            headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
                "anthropic-version": "2023-06-01",
            },
            body: JSON.stringify({
                model: "claude-opus-5-5",
                // Not lowered with the length limits: this model always thinks,
                // and its thinking counts against max_tokens. The longest valid
                // copy (STORE_COPY_MAX_CHARS) is about 15,000 characters in two
                // languages, some 6,000 tokens, so a few thousand would cut
                // long replies off mid-JSON (a paid call for a 502). The
                // platform's day bounds the spend instead.
                max_tokens: 16000,
                output_config: {
                    format: { type: "json_schema", schema: STORE_COPY_SCHEMA },
                },
                messages: buildStoreCopyMessages({
                    businessName: parsed.data.business_name,
                    sells: parsed.data.sells,
                    packId: pack.id,
                }),
            }),
        });
    } catch {
        return NextResponse.json({ error: "AI request failed" }, { status: 502 });
    }

    let payload: unknown;
    try {
        payload = res.ok ? await res.json() : await res.text();
    } catch (err) {
        console.error("[AI StoreCopy] unreadable Anthropic response", res.status, err);
        return NextResponse.json({ error: "AI generation failed" }, { status: 502 });
    }
    if (!res.ok) {
        console.error("[AI StoreCopy] Anthropic error", res.status, String(payload).slice(0, 200));
        return NextResponse.json({ error: "AI generation failed" }, { status: 502 });
    }

    const message = anthropicMessageSchema.safeParse(payload);
    const block = message.success ? message.data.content.find((b) => b.type === "text") : undefined;
    const copy = parseStoreCopy(block?.text ?? null);
    // parseStoreCopy returns null for a malformed shape AND for copy that
    // broke the no-invented-claims rule — neither may reach a store.
    if (!copy) {
        return NextResponse.json({ error: "AI returned unusable copy" }, { status: 502 });
    }

    return NextResponse.json({ copy, pack_id: pack.id });
}

export const POST = withFailureReport("api/ai/store-copy POST", handlePOST);
