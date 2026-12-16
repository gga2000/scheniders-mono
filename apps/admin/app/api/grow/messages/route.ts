import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { MESSAGE_MAX } from "@/lib/grow";
import { messageRefusal } from "@/lib/grow-server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  body: z.string().trim().min(1).max(MESSAGE_MAX),
  group_key: z.string().min(1).max(40),
  group_label: z.string().trim().min(1).max(80),
  tenant_ids: z.array(z.uuid()).min(1).max(1000),
});

/**
 * Step one of a group message (build plan idea 15): it goes to Ali's own
 * shop first, so he sees it on his phone as the owners will. Sending to the
 * shops is /api/grow/messages/[id]/send, and the database refuses it
 * without this step (admin_shop_message_test / _send).
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write the words and pick who gets them." }, { status: 400 });
  const { body, group_key, group_label, tenant_ids } = parsed.data;

  try {
    const { data, error } = await createAdminClient().rpc("admin_shop_message_test", {
      p_actor: admin.user.id,
      p_body: body,
      p_group_key: group_key,
      p_group_label: group_label,
      p_tenant_ids: tenant_ids,
    });
    if (error) {
      const refusal = messageRefusal(error);
      if (refusal) return NextResponse.json(refusal);
      throw error;
    }
    const answer = data as { id: number; shops: number };
    await logAdminAction(admin, "shop_message_try", {
      details: { message_id: answer.id, group: group_label, shops: answer.shops, body },
    });
    return NextResponse.json({ success: true, ...(data as Record<string, unknown>) });
  } catch (error) {
    console.error("Shop message test error:", error);
    return NextResponse.json({ error: "Failed to send the test" }, { status: 500 });
  }
}
