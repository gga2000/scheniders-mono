import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { unfinishedSignupsSchema } from "@/lib/unfinished-signups";

/**
 * People who left the sign-up after giving their number (admin_signup_starts).
 * A failed or misshapen read answers 500, never an empty list.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "handle_support");
  if (auth instanceof NextResponse) return auth;

  const { data, error } = await createAdminClient().rpc("admin_signup_starts");
  if (error) {
    console.error("Unfinished sign-ups read failed:", error);
    return NextResponse.json({ error: "Failed to read the unfinished sign-ups" }, { status: 500 });
  }
  const parsed = unfinishedSignupsSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Unfinished sign-ups came back misshapen:", parsed.error.issues[0]);
    return NextResponse.json({ error: "Failed to read the unfinished sign-ups" }, { status: 500 });
  }
  return NextResponse.json({ people: parsed.data });
}
