import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIraqiMobile, takePhonesOut } from "@scheniders/shared";
import { openShopperMessage, refuse } from "@/lib/shopper-message";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  tenant_id: z.string().uuid(),
  product_id: z.string().uuid(),
  question: z.string().trim().min(2).max(400),
  phone: z.string().max(30).optional(),
});

/** A shopper asks about a product. The question may be shown to everyone
 *  once answered, so a phone number typed inside it moves to its own field. */
export async function POST(req: Request): Promise<NextResponse> {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return refuse("invalid", 400);
  const { tenant_id, product_id, question, phone } = parsed.data;
  const typed = phone ? normalizeIraqiMobile(phone) : null;
  if (phone && !typed) return refuse("invalid", 400);
  const { text, phone: inside } = takePhonesOut(question);
  if (text.length < 2) return refuse("invalid", 400);
  const mobile = typed ?? inside;

  const gate = await openShopperMessage(req.headers, "question", tenant_id);
  if ("refusal" in gate) return gate.refusal;
  // The product must be one this store shows.
  const { data: product, error: productError } = await gate.db
    .from("products")
    .select("id")
    .eq("tenant_id", tenant_id)
    .eq("id", product_id)
    .eq("is_visible", true)
    .eq("status", "active")
    .eq("is_archived", false)
    .maybeSingle();
  if (productError) {
    console.error("[api/questions] product lookup failed:", productError);
    return refuse("failed", 500);
  }
  if (!product) return refuse("closed", 404);

  const { data, error } = await gate.db
    .from("product_questions")
    .insert({ tenant_id, product_id, question: text, phone: mobile })
    .select("id")
    .single();
  if (error) {
    console.error("[api/questions] insert failed:", error);
    return refuse("failed", 500);
  }
  return NextResponse.json({ id: data.id, text, has_phone: mobile !== null });
}
