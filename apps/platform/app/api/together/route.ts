import { NextRequest, NextResponse } from "next/server";
import { isOAuthClientToken } from "@scheniders/shared";
import { env } from "@/lib/env";
import { withFailureReport } from "@/lib/job-monitor";
import { isOwnRead, togetherRequestSchema, type OwnRead, type TogetherLine, type TogetherRead } from "@/lib/together-protocol";
import { GET as primeConnection } from "@/app/api/prime/connection/route";
import { GET as reads } from "@/app/api/reads/route";
import { GET as autoSendStatus } from "@/app/api/settings/auto-send/status/route";
import { GET as metaAds } from "@/app/api/settings/meta-ads/route";
import { GET as support } from "@/app/api/support/route";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Just under the browser's own ten seconds, so a stuck read is answered rather than cut. */
const READ_TIMEOUT_MS = 9_500;

const OWN: Record<OwnRead, (request: NextRequest) => Promise<Response>> = {
    "/api/prime/connection": primeConnection,
    "/api/reads": reads,
    "/api/settings/auto-send/status": autoSendStatus,
    "/api/settings/meta-ads": metaAds,
    "/api/support": support,
};

/** The answer headers the database client reads. */
const ANSWER_HEADERS = ["content-type", "content-range", "preference-applied", "retry-after"];

function ask(read: TogetherRead, authorization: string, origin: string): Promise<Response> {
    const pathname = read.path.split("?", 1)[0];
    if (isOwnRead(pathname)) return OWN[pathname](new NextRequest(new URL(read.path, origin), { headers: { authorization } }));
    return fetch(new URL(read.path, env.NEXT_PUBLIC_SUPABASE_URL), {
        method: read.method,
        headers: { ...read.headers, apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, authorization },
        body: read.method === "POST" ? read.body : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
}

async function answer(i: number, read: TogetherRead, authorization: string, origin: string): Promise<TogetherLine> {
    try {
        const response = await ask(read, authorization, origin);
        const headers: Record<string, string> = {};
        for (const name of ANSWER_HEADERS) {
            const value = response.headers.get(name);
            if (value !== null) headers[name] = value;
        }
        return { i, status: response.status, headers, body: await response.text() };
    } catch (failure) {
        const message = failure instanceof Error ? failure.message : "failed";
        return { i, status: 504, headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) };
    }
}

/**
 * POST /api/together: the reads one page asks for in the same moment, in one
 * request (lib/together.ts). It adds no rights: every read goes on with the
 * caller's own token and the public key, exactly as the browser would send it,
 * so row security decides what comes back. Only reads are let through
 * (mayTravel), and each answer is sent the moment it is ready, so a slow one
 * holds nobody up.
 */
async function handlePOST(request: NextRequest) {
    const authorization = request.headers.get("authorization");
    const token = authorization?.replace(/^Bearer\s+/i, "");
    if (!authorization || !token || isOAuthClientToken(token)) {
        return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    const parsed = togetherRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });

    const { origin } = request.nextUrl;
    const encoder = new TextEncoder();
    const lines = new ReadableStream<Uint8Array>({
        async start(controller) {
            await Promise.all(parsed.data.reads.map(async (read, i) => {
                const line = await answer(i, read, authorization, origin);
                if (!request.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
            }));
            if (!request.signal.aborted) controller.close();
        },
    });
    // text/plain: a type the edge compresses. Never kept by a browser or a shared cache.
    return new Response(lines, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
}

export const POST = withFailureReport("api/together POST", handlePOST);
