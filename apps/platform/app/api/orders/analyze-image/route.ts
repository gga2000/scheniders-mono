import { NextRequest, NextResponse } from "next/server";
import { extractOrderFromImage } from "@/lib/gemini-order-extractor";
import { validateImageUpload } from "@/lib/order-image-upload";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { geminiRefusalResponse, spendGeminiCall } from "@/lib/gemini-budget";
import { withFailureReport } from "@/lib/job-monitor";
import { createSupabaseServerClientWithToken, createSupabaseServiceClient } from "@/lib/supabase-server";
import { giveBackScreenshotRead, planLimitBody, takeScreenshotRead } from "@/lib/plan-allowance";
import type { CatalogueLine } from "@/lib/orders/order-catalogue";
import { loadShopCatalogue } from "@/lib/orders/shop-catalogue";
import { screenshotOrderOf } from "@/lib/orders/screenshot-order";

/**
 * Per-store ceiling on image analyses. Bulk upload sends one request per image,
 * and a merchant photographing a stack of receipts is a normal burst, so the
 * window is generous enough not to interrupt real work while still bounding
 * what a single store can spend against the Gemini key.
 */
const ANALYZE_IMAGE_LIMIT = 60;
const ANALYZE_IMAGE_WINDOW_SECONDS = 60;

/**
 * The store's products for Gemini to pick from: the store the session belongs
 * to, read with the caller's own token, never a list or a store id from the
 * request. A screenshot is still worth reading without them (the customer and
 * the address are most of the work), so when the products cannot be read the
 * failure is logged and the products the chat names go to the notes instead.
 */
async function catalogueFor(request: NextRequest, tenantId: string): Promise<CatalogueLine[]> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  try {
    return await loadShopCatalogue(createSupabaseServerClientWithToken(token), tenantId);
  } catch (err) {
    console.error("[analyze-image] could not read the store's products:", err);
    return [];
  }
}

async function handlePOST(request: NextRequest) {
  try {
    // Each analysis is a billed Gemini call: only a store member who may create
    // orders may spend, the store's spend is capped (half for a trial store in
    // its first day), and the cap fails closed.
    const caller = await requireMeteredCaller(request, {
      bucket: "analyze-image",
      limit: ANALYZE_IMAGE_LIMIT,
      windowSeconds: ANALYZE_IMAGE_WINDOW_SECONDS,
      // Reading an order off a photo is the first step of creating one.
      permission: "orders.create",
      halfForNewTrialStores: true,
    });
    if (!caller.ok) return caller.response;

    const formData = await request.formData();
    // Validate before reading the body into memory or forwarding it: the upload
    // is base64-encoded and billed to the Gemini account, and the declared MIME
    // type is client-supplied. A wrong field type used to reach `file.type` as
    // an unchecked cast and fail deeper as a 500.
    const image = formData.get("image");
    const validation = validateImageUpload(image);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: validation.status });
    }
    // Narrow for `arrayBuffer()` without casting. validateImageUpload has
    // already checked size and type; this satisfies the compiler honestly.
    if (!(image instanceof File)) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    // Start reads 10 chat photos a month (orders.screenshots); the photo is
    // counted before Google is asked and given back when no read comes of it.
    const db = createSupabaseServiceClient();
    const allowance = await takeScreenshotRead(db, caller.tenantId);
    if (!allowance.ok) {
      if ("error" in allowance) {
        console.error(`[analyze-image] photo reads could not be counted: ${allowance.error}`);
        return NextResponse.json({ error: "Failed to analyze image" }, { status: 503 });
      }
      return NextResponse.json(planLimitBody("screenshot_reads", allowance.used, allowance.limit), { status: 403 });
    }
    const giveBack = () => giveBackScreenshotRead(db, caller.tenantId, allowance.month);

    const [bytes, catalogue] = await Promise.all([image.arrayBuffer(), catalogueFor(request, caller.tenantId)]);

    // Counted in the platform's daily Gemini budget, which fails closed.
    const spend = await spendGeminiCall(caller.tenantId, { newTrial: caller.newTrial });
    if (!spend.ok) {
      await giveBack();
      return geminiRefusalResponse(spend);
    }

    try {
      // Forward the normalized type, never the raw client header. Gemini
      // answers with numbers of the list sent; screenshotOrderOf keeps only
      // those, as this store's order lines.
      const read = await extractOrderFromImage(spend.ticket, Buffer.from(bytes), validation.mimeType, catalogue.map((line) => line.label));
      return NextResponse.json({ success: true, data: screenshotOrderOf(read, catalogue) });
    } catch (err) {
      // Log the detail; do not return it. The upstream message can carry model
      // names and key-configuration state, which the browser has no use for.
      console.error("[analyze-image] Gemini extraction failed:", err);
      await giveBack();
      return NextResponse.json({ error: "Failed to analyze image" }, { status: 502 });
    }
  } catch (error) {
    const err = error as Error;
    console.error("[analyze-image] route error:", err.message, err.stack);
    return NextResponse.json({ error: "Failed to analyze image" }, { status: 500 });
  }
}

export const POST = withFailureReport("api/orders/analyze-image POST", handlePOST);
