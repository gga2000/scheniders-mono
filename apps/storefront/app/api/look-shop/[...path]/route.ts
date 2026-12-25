import { NextResponse } from "next/server";
import { answerLookShopCall } from "@/lib/look-shops/answers";
import { lookShopBySlug } from "@/lib/look-shops/look-shop";
import { storeKeyFromRequest } from "@/lib/store-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Every call a preview shop's pages make lands here (proxy, LOOK_SHOP_API),
 * whichever store route they named. The answers keep nothing: a pretend order
 * reaches the thank-you page and no further (lib/look-shops/answers).
 */
async function answer(req: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
  const { path } = await params;
  const storeKey = storeKeyFromRequest(req.headers);
  const shop = storeKey ? await lookShopBySlug(storeKey) : null;
  if (!shop) return NextResponse.json({ error: "Unknown store" }, { status: 404 });
  const isJson = req.headers.get("content-type")?.includes("application/json") ?? false;
  const { status, json } = answerLookShopCall({
    shop,
    method: req.method,
    path: path.join("/"),
    query: new URL(req.url).searchParams,
    // No body, or one that is not JSON, reads as none.
    body: isJson ? await req.json().catch(() => null) : null,
  });
  const headers = { "Cache-Control": "no-store" };
  return json === null ? new NextResponse(null, { status, headers }) : NextResponse.json(json, { status, headers });
}

export const GET = answer;
export const POST = answer;
export const DELETE = answer;
