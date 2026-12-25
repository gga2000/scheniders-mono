import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIraqiMobile } from "@scheniders/shared";
import { openShopperMessage, refuse } from "@/lib/shopper-message";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  tenant_id: z.string().uuid(),
  wanted: z.string().trim().min(2).max(300),
  searched: z.string().trim().max(200).optional(),
  phone: z.string().max(30).optional(),
});

/** A shopper searched, found nothing, and says what they want. */
export async function POST(req: Request): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return refuse("invalid", 400);
  const { tenant_id, wanted, searched, phone } = parsed.data;
  const mobile = phone ? normalizeIraqiMobile(phone) : null;
  if (phone && !mobile) return refuse("invalid", 400);

  const gate = await openShopperMessage(req.headers, "wish", tenant_id);
  if ("refusal" in gate) return gate.refusal;
  const { error } = await gate.db
    .from("product_wishes")
    .insert({ tenant_id, wanted, searched: searched || null, phone: mobile });
  if (error) {
    console.error("[api/wishes] insert failed:", error);
    return refuse("failed", 500);
  }
  return NextResponse.json({ has_phone: mobile !== null });
}
