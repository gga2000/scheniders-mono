import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { staffRateLimit } from "@/lib/staff-rate-limit";
import { TakeBackBodySchema, stepRefusal } from "@/lib/shop-window-steps";

export const dynamic = "force-dynamic";

const answerSchema = z.object({ success: z.literal(true), amount_iqd: z.number(), new_balance: z.number() });

/**
 * POST {tx_id, reason}: take back money a staff member added by hand by
 * mistake (package 3, idea 7). Super admins only, within 30 minutes, once,
 * and only while the shop has not spent it. admin_take_back_topup checks
 * every rule under the wallet's lock, writes a matching minus line (the
 * first line stays) and the staff log line.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "take_back_money");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;
  const limited = await staffRateLimit(admin.user.id, "take-back");
  if (limited) return limited;

  const parsed = TakeBackBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { data, error } = await createAdminClient().rpc("admin_take_back_topup", {
    p_tenant_id: id,
    p_tx_id: parsed.data.tx_id,
    p_admin_id: admin.user.id,
    p_reason: parsed.data.reason,
  });
  const refusal = stepRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  const answer = answerSchema.safeParse(data);
  if (error || !answer.success) {
    console.error("[window/take-back] failed:", id, error?.message ?? answer.error?.message);
    return NextResponse.json({ error: "Could not take the money back. Check the wallet before trying again." }, { status: 500 });
  }
  return NextResponse.json({ success: true, amount: answer.data.amount_iqd, newBalance: answer.data.new_balance });
}
