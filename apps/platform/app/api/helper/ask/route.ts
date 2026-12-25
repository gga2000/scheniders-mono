import * as Sentry from "@sentry/nextjs";
import { after, NextRequest, NextResponse } from "next/server";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { closeQuestion, helperApiKey, takeQuestion } from "@/lib/helper/access";
import { answerQuestion } from "@/lib/helper/answer";
import { helperCaller } from "@/lib/helper/caller";
import { helperAskSchema, type HelperError, type HelperEvent } from "@/lib/helper/protocol";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";
/** Several lookups and model calls can take a while; the panel shows words as they come. */
export const maxDuration = 120;

const refuse = (error: HelperError, status: number) => NextResponse.json({ error }, { status });

/**
 * One question to the helper. The answer comes back as lines of JSON
 * (HelperEvent) while it is written. A look-only support view is refused by
 * requireRequestCaller, because this is not a read.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const signedIn = await requireMeteredCaller(request, {
        bucket: "helper-ask",
        limit: 120,
        perUserLimit: 60,
        windowSeconds: 3600,
        refuseWhileLocked: true,
    });
    if (!signedIn.ok) return signedIn.response;

    const ask = helperAskSchema.safeParse(await request.json().catch(() => null));
    if (!ask.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

    const apiKey = helperApiKey();
    if (!apiKey) return refuse("off", 403);
    const taken = await takeQuestion(signedIn.tenantId, signedIn.userId);
    if (!taken.ok) {
        // Every shop is paused: someone has to know, because only raising a cap (lib/helper/model.ts) or waiting ends it.
        if (taken.reason === "paused") Sentry.captureMessage("Fermi's helper reached a platform cap and is paused for every shop", "warning");
        return refuse(taken.reason, taken.reason === "off" ? 403 : 429);
    }

    const caller = helperCaller(request, signedIn);
    // The person closing the panel ends the stream, and with it the model call.
    const stop = new AbortController();
    const signal = AbortSignal.any([request.signal, stop.signal]);
    const encoder = new TextEncoder();
    // When the person leaves, the response ends before the cost is written: keep the server up until it is.
    let costWritten: () => void = () => {};
    const closed = new Promise<void>((done) => (costWritten = done));
    after(() => closed);
    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            const emit = (event: HelperEvent) => {
                if (!signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
            };
            const result = await answerQuestion({ apiKey, caller, ask: ask.data, signal, emit });
            // The answer is already on the screen; until its cost is written it counts as the most a question may cost.
            await closeQuestion(taken.id, result).catch((err: unknown) => Sentry.captureException(err));
            costWritten();
            const givenBack = result.outcome === "failed" && result.costMicroUsd === 0;
            emit({ type: "done", used: givenBack ? taken.used - 1 : taken.used, limit: taken.limit, nothing: result.nothing });
            if (!signal.aborted) controller.close();
        },
        cancel() {
            stop.abort();
        },
    });
    return new Response(stream, {
        headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" },
    });
}

export const POST = withFailureReport("api/helper/ask POST", handlePOST);
