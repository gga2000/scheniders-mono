import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, requireAdminPermission } from "@/lib/api-auth";
import { staffTextRowsSchema, staffTextSaveSchema } from "@/lib/staff-texts";

/**
 * The WhatsApp texts staff changed (idea 25). Every staff member reads them:
 * the message buttons fill them in. Only a super admin changes one
 * (edit_staff_texts); an empty text puts the built-in wording back.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const { data, error } = await createAdminClient().rpc("admin_staff_texts");
  const parsed = staffTextRowsSchema.safeParse(data);
  if (error || !parsed.success) {
    console.error("Staff texts read failed:", error ?? parsed.error?.issues[0]);
    return NextResponse.json({ error: "Failed to read the WhatsApp texts" }, { status: 500 });
  }
  return NextResponse.json({ texts: parsed.data });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdminPermission(request, "edit_staff_texts");
  if (auth instanceof NextResponse) return auth;

  const parsed = staffTextSaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { error } = await createAdminClient().rpc("admin_save_staff_text", {
    _key: parsed.data.key,
    _body: parsed.data.body,
    _admin_user_id: auth.user.id,
  });
  if (error) {
    console.error("Staff text save failed:", error);
    return NextResponse.json({ error: "Failed to save the text" }, { status: 500 });
  }
  return NextResponse.json({ success: true, key: parsed.data.key, reset: parsed.data.body.trim() === "" });
}
