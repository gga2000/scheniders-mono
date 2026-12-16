import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

/**
 * POST /api/system-status/test-alert: send the status alert once, now, so a
 * super admin sees it reaches their phone before a real one has to.
 * Super admins only (update_settings). `sent` is false when no super admin
 * has turned on alerts on a device, or the push sender is not set up.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  try {
    const { data, error } = await createAdminClient().rpc("system_status_push", {
      p_title: "Test alert",
      p_body: "Status alerts reach this phone. A red part sends one like this.",
      p_tag: "status-test",
    });
    if (error) throw error;
    const sent = data === true;
    await logAdminAction(admin, "status_test_alert", { details: { sent } });
    return NextResponse.json({ sent });
  } catch (error) {
    console.error("System status test alert error:", error);
    return NextResponse.json({ error: "Failed to send the test alert" }, { status: 500 });
  }
}
