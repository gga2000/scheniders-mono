import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { setupPricesSchema, setupRefusal } from "@/lib/shop-setup";

export const dynamic = "force-dynamic";

/**
 * POST {baghdad, others}: the shop's first delivery prices, in IQD, typed
 * with the owner on the phone. Refused when the shop already has prices:
 * admin_setup_delivery_prices never writes over the owner's own.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "set_up_shops");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = setupPricesSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { error } = await createAdminClient().rpc("admin_setup_delivery_prices", {
    _admin: admin.user.id,
    _tenant: id,
    _baghdad: parsed.data.baghdad,
    _others: parsed.data.others,
  });
  const refusal = setupRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[setup] delivery prices failed:", id, error.message);
    return NextResponse.json({ error: "The prices were not saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
