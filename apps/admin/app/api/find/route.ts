import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { FIND_MAX_LENGTH, FIND_MIN_LENGTH, findSchema } from "@/lib/my-work";

export const dynamic = "force-dynamic";

/**
 * GET /api/find?q=… — the top search (admin_find): shops by number, name or
 * owner phone; orders by order number or the customer's phone (any 6+ digits
 * for a super admin, the whole number for everyone else, so searching cannot
 * work out the hidden digits); customers as one row per phone. Every staff member may search;
 * phones come half hidden (0770 ••• 4412) and without the address unless
 * the login is a super admin (build plan, packages 4 and 5). The hiding is
 * done in the database, so a full number never reaches a support login's
 * browser.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, FIND_MAX_LENGTH);
  if (query.length < FIND_MIN_LENGTH) {
    return NextResponse.json({ error: `Type at least ${FIND_MIN_LENGTH} characters` }, { status: 400 });
  }

  const { data, error } = await createAdminClient().rpc("admin_find", {
    _query: query,
    _mask: !hasPermission(admin.role, "see_full_phones"),
    _limit: 20,
  });
  if (error) {
    console.error("Find API error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
  const parsed = findSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Find API: unexpected answer", parsed.error.issues.slice(0, 3));
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
  return NextResponse.json(parsed.data);
}
