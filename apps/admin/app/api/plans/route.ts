import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { applyAnswerSchema, EDITABLE_PLANS, LIMIT_FIELDS, planBoardSchema } from "@/lib/plan-control";

export const dynamic = "force-dynamic";

/**
 * «Plans and prices» (build plan package 6): only a super admin opens it
 * (update_settings), and every save also checks an active super admin in the
 * database (admin_plan_apply).
 *   GET  — the page in one read (admin_plan_board).
 *   POST — a dry run (apply false: what each change touches) or a save.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;
  try {
    const { data, error } = await createAdminClient().rpc("admin_plan_board");
    if (error) throw error;
    return NextResponse.json(planBoardSchema.parse(data));
  } catch (error) {
    console.error("Plans board error:", error);
    return NextResponse.json({ error: "Failed to load the plans" }, { status: 500 });
  }
}

const changeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("limit"), plan: z.enum(EDITABLE_PLANS), field: z.enum(LIMIT_FIELDS), value: z.number().int().nullable() }),
  z.object({ kind: z.literal("feature"), key: z.string().min(1).max(60), min_plan: z.enum(EDITABLE_PLANS) }),
]);

const bodySchema = z.object({
  changes: z.array(changeSchema).min(1).max(60),
  reason: z.string().trim().max(300).default(""),
  version: z.number().int().min(0),
  apply: z.boolean(),
});

export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Send the changes, the page version and whether to save." }, { status: 400 });
  }
  const { changes, reason, version, apply } = parsed.data;

  try {
    const { data, error } = await createAdminClient().rpc("admin_plan_apply", {
      p_actor: admin.user.id,
      p_changes: changes,
      p_reason: reason,
      p_version: version,
      p_apply: apply,
    });
    if (error) throw error;
    const answer = applyAnswerSchema.parse(data);
    if (answer.success && answer.applied) {
      await logAdminAction(admin, "plan_change_saved", { details: { change_id: answer.id, reason, changes: answer.changes } });
    }
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Plans save error:", error);
    return NextResponse.json({ error: "Failed to check the changes" }, { status: 500 });
  }
}
