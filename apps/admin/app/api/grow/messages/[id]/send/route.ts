import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { messageRefusal } from "@/lib/grow-server";

export const dynamic = "force-dynamic";

const idSchema = z.coerce.number().int().positive();

/**
 * Step two of a group message: send the tested message to the shops' owners
 * (in the app and as a phone alert, through the merchant push path). The
 * database allows it only after Ali's own test of the same message, within
 * 2 hours, and once a Baghdad day (admin_shop_message_send).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: "Unknown message" }, { status: 400 });

  try {
    const { data, error } = await createAdminClient().rpc("admin_shop_message_send", {
      p_actor: admin.user.id,
      p_message_id: id.data,
    });
    if (error) {
      const refusal = messageRefusal(error);
      if (refusal) return NextResponse.json(refusal);
      throw error;
    }
    const answer = data as { reached: number; skipped: number };
    await logAdminAction(admin, "shop_message_sent", {
      details: { message_id: id.data, reached: answer.reached, skipped: answer.skipped },
    });
    return NextResponse.json({ success: true, ...(data as Record<string, unknown>) });
  } catch (error) {
    console.error("Shop message send error:", error);
    return NextResponse.json({ error: "Failed to send the message" }, { status: 500 });
  }
}
