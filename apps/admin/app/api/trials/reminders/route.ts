import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, requireAdminPermission } from "@/lib/api-auth";
import { trialReminderRowsSchema, trialReminderSwitchSchema } from "@/lib/trial-reminders";

/** The four automatic trial reminders with their switch and 30 days of sent and opened. */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const { data, error } = await createAdminClient().rpc("admin_trial_reminders");
  const parsed = trialReminderRowsSchema.safeParse(data);
  if (error || !parsed.success) {
    console.error("Trial reminders read failed:", error ?? parsed.error?.issues[0]);
    return NextResponse.json({ error: "Failed to read the reminders" }, { status: 500 });
  }
  return NextResponse.json({ reminders: parsed.data });
}

/** Switch one reminder on or off: super admins only, logged by the database. */
export async function PUT(request: NextRequest) {
  const auth = await requireAdminPermission(request, "manage_trial_reminders");
  if (auth instanceof NextResponse) return auth;

  const parsed = trialReminderSwitchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { error } = await createAdminClient().rpc("admin_set_trial_reminder", {
    _key: parsed.data.key,
    _on: parsed.data.on,
    _admin_user_id: auth.user.id,
  });
  if (error) {
    console.error("Trial reminder switch failed:", error);
    return NextResponse.json({ error: "Failed to switch the reminder" }, { status: 500 });
  }
  return NextResponse.json({ success: true, ...parsed.data });
}
