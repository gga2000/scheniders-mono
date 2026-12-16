import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { logAdminActivity } from "@/lib/activity-logger";
import { notAnId } from "@/lib/route-id";
import { staffRateLimit } from "@/lib/staff-rate-limit";
import { readWindowOwner } from "@/lib/window-owner";

export const dynamic = "force-dynamic";

/**
 * POST: mail the shop's owner a one-time login link (package 3, idea 26), for
 * an owner who cannot get in. Every staff member who handles support may send
 * it; it goes only to the owner's own login email, read here on the server,
 * and never makes a new account. The mail is the auth server's magic-link
 * template; it opens the merchant app's Orders page.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "handle_support");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;
  const limited = await staffRateLimit(admin.user.id, "login-link");
  if (limited) return limited;

  const supabase = createAdminClient();
  const owner = await readWindowOwner(supabase, id);
  if (owner === "failed") return NextResponse.json({ error: "Could not read the shop's owner. Try again." }, { status: 500 });
  if (!owner?.email) return NextResponse.json({ error: "This shop has no owner login to send a link to." }, { status: 409 });

  const { error } = await supabase.auth.signInWithOtp({ email: owner.email, options: { shouldCreateUser: false } });
  if (error) {
    if (error.status === 429) {
      return NextResponse.json({ error: "A link went to this owner a moment ago. Wait a minute, then send again." }, { status: 429 });
    }
    console.error("[window/login-link] send failed:", id, error.message);
    return NextResponse.json({ error: "The login link was not sent. Try again." }, { status: 502 });
  }

  await logAdminActivity({
    adminUserId: admin.user.id,
    actorEmail: admin.user.email ?? null,
    tenantId: id,
    action: "owner_login_link_sent",
    details: { owner_id: owner.userId, email: owner.email },
  });
  return NextResponse.json({ success: true, email: owner.email });
}
