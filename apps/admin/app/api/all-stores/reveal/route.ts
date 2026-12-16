import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { reveal, revealBody, writeFailure } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/**
 * POST: "Show number": the full numbers of one person or one order. The
 * database checks the super admin again and writes the staff log line, which
 * names the customer by the hidden number only.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const body = revealBody.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }

  try {
    const shown = await reveal(createAdminClient(), auth.user, body.data.key ?? null, body.data.order_id ?? null);
    return NextResponse.json(shown, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const known = writeFailure(error);
    if (known) return known;
    console.error("Show number API error:", error);
    return NextResponse.json({ error: "Failed to show the number" }, { status: 500 });
  }
}
