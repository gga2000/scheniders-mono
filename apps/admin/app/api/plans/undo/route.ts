import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { applyAnswerSchema } from "@/lib/plan-control";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  id: z.number().int().positive(),
  reason: z.string().trim().max(300).default(""),
  apply: z.boolean(),
});

/**
 * POST /api/plans/undo: put the newest saved change back (admin_plan_undo).
 * A dry run first says what putting it back touches; the save is a new
 * change in the log that names the one it undid.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Name the change to undo." }, { status: 400 });

  try {
    const { data, error } = await createAdminClient().rpc("admin_plan_undo", {
      p_actor: admin.user.id,
      p_change_id: parsed.data.id,
      p_reason: parsed.data.reason,
      p_apply: parsed.data.apply,
    });
    if (error) throw error;
    const answer = applyAnswerSchema.parse(data);
    if (answer.success && answer.applied) {
      await logAdminAction(admin, "plan_change_undone", { details: { change_id: answer.id, undo_of: parsed.data.id } });
    }
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Plans undo error:", error);
    return NextResponse.json({ error: "Failed to undo the change" }, { status: 500 });
  }
}
