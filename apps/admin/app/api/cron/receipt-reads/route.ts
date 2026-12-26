import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireCronAuth } from "@/lib/cron-auth";
import { readNextReceipt } from "@/lib/receipt-reader";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/receipt-reads: every 2 minutes (vercel.json `crons`, with the
 * project's CRON_SECRET as its bearer token). Reads the next waiting receipt.
 * Does nothing without a Claude key, or while the reader is switched off.
 */
export async function GET(request: Request) {
  const refused = requireCronAuth(request);
  if (refused) {
    await Sentry.flush(2000);
    return refused;
  }
  try {
    return NextResponse.json({ result: await readNextReceipt(createAdminClient()) });
  } catch (error) {
    // The receipt itself waits for staff as always; the page says it was not read.
    Sentry.captureException(error, { fingerprint: ["receipt-reader"] });
    console.error("Reading a receipt failed:", error);
    await Sentry.flush(2000);
    return NextResponse.json({ error: "Failed to read the receipt" }, { status: 500 });
  }
}
