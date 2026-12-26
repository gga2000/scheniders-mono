import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { partSchema } from "@/lib/system-status";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  part: partSchema,
  off: z.boolean(),
  note: z.string().trim().max(200).default(""),
});

/**
 * PUT /api/system-status/parts: stop watching a part (beige on the page,
 * never an alert; the part itself is not touched) or watch it again. Super
 * admins only (update_settings);
 * system_set_part_off checks the person is an active super admin too and
 * writes the staff log row.
 */
export async function PUT(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Name a part and whether it is off." }, { status: 400 });
  }

  try {
    const { error } = await createAdminClient().rpc("system_set_part_off", {
      p_part: parsed.data.part,
      p_off: parsed.data.off,
      p_admin: admin.user.id,
      p_note: parsed.data.note,
    });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("System status part switch error:", error);
    return NextResponse.json({ error: "Failed to switch the part" }, { status: 500 });
  }
}
