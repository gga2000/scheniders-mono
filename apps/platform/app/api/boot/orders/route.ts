import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { withFailureReport } from "@/lib/job-monitor";
import { readBootOrders } from "@/lib/boot/orders-read";

export const dynamic = "force-dynamic";

/** Per-user answers: never kept by a browser or a shared cache. */
const PRIVATE = { "Cache-Control": "private, no-store" };

/**
 * GET /api/boot/orders?filters=[…] — the orders list the page opens on
 * (lib/boot/orders.ts), `&phone=1` from a phone. 401 when signed out, 204 when there is no list to
 * send, 500 (reported) when a read fails; the page then reads the list itself.
 */
async function handleGET(request: NextRequest) {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.getClaims();
    const userId = data?.claims?.sub;
    if (error || !userId) return NextResponse.json({ error: "Not signed in" }, { status: 401, headers: PRIVATE });

    const asked = request.nextUrl.searchParams;
    const list = await readBootOrders(client, userId, asked.get("filters"), Date.now(), asked.get("phone") === "1");
    if (!list) return new NextResponse(null, { status: 204, headers: PRIVATE });
    return NextResponse.json(list, { headers: PRIVATE });
}

export const GET = withFailureReport("api/boot/orders GET", handleGET);
