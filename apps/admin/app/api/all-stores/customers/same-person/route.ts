import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { samePerson, samePersonBody, writeFailure } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/**
 * POST: "Same person": two customers are one person (two numbers the shops
 * could not join). Undone from the person's window. The database checks the
 * super admin again and writes the staff log line.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const body = samePersonBody.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }

  try {
    return NextResponse.json(await samePerson(createAdminClient(), auth.user, body.data.a, body.data.b));
  } catch (error) {
    const known = writeFailure(error);
    if (known) return known;
    console.error("Same person API error:", error);
    return NextResponse.json({ error: "Failed to join the two" }, { status: 500 });
  }
}
