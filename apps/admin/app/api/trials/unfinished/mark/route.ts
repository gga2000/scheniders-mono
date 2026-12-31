import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { signupMarkInputSchema } from "@/lib/unfinished-signups";

/**
 * What staff did about someone who left the sign-up: messaged them, took them
 * off the list, or put them back. The database marks every visit of that
 * number and writes the staff log line in one step (admin_signup_start_mark).
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "handle_support");
  if (auth instanceof NextResponse) return auth;

  const parsed = signupMarkInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { data, error } = await createAdminClient().rpc("admin_signup_start_mark", {
    _id: parsed.data.id,
    _mark: parsed.data.mark,
    _admin_user_id: auth.user.id,
  });
  if (error) {
    console.error("Unfinished sign-up mark failed:", error);
    return NextResponse.json({ error: "Failed to save it" }, { status: 500 });
  }
  const done = typeof data === "object" && data !== null && "success" in data && data.success === true;
  if (!done) return NextResponse.json({ error: "This person is no longer on the list." }, { status: 404 });
  return NextResponse.json({ success: true });
}
