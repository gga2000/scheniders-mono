import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { setupStepSchema, setupRefusal } from "@/lib/shop-setup";

export const dynamic = "force-dynamic";

/**
 * POST {step}: start the set-up call, mark the store link sent, or finish.
 * Finishing also ticks off the shop's welcome call (admin_setup_call_step).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "set_up_shops");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = setupStepSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { error } = await createAdminClient().rpc("admin_setup_call_step", {
    _admin: admin.user.id,
    _tenant: id,
    _step: parsed.data.step,
  });
  const refusal = setupRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[setup] step failed:", id, error.message);
    return NextResponse.json({ error: "The step was not saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
