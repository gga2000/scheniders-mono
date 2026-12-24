import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { renderPdf } from "@/lib/pdf-browser";
import { withFailureReport } from "@/lib/job-monitor";
import { baghdadDayKey } from "@/lib/order-window";

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Allow up to 60s for large batches

const CSS_LENGTH = /^\d{1,4}(\.\d{1,2})?(mm|cm|in|px)$/;
const bodySchema = z.object({
  html: z.string().min(1).max(8_000_000),
  pageWidth: z.string().regex(CSS_LENGTH).default('80mm'),
  pageHeight: z.string().regex(CSS_LENGTH).default('120mm'),
});

/**
 * Generate high-quality PDF from HTML using headless Chrome.
 * Uses local Chrome in development, @sparticuz/chromium on Vercel (lib/pdf-browser).
 */
async function handlePOST(req: NextRequest) {
  try {
    // Headless Chrome is billed compute: store members only, capped per store.
    const caller = await requireMeteredCaller(req, { bucket: "label-pdf", limit: 120, windowSeconds: 3600 });
    if (!caller.ok) return caller.response;

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid label request' }, { status: 400 });
    }
    const { html, pageWidth, pageHeight } = parsed.data;

    const pdf = await renderPdf(html, (page) =>
      page.pdf({
        width: pageWidth,
        height: pageHeight,
        printBackground: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
        preferCSSPageSize: true,
        scale: 1,
      }),
    );

    return new NextResponse(pdf as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="labels-${baghdadDayKey()}.pdf"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (error) {
    console.error('PDF GENERATION ERROR:', error);

    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 });
  }
}

export const POST = withFailureReport("api/generate-batch-pdf POST", handlePOST);
