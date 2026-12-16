import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { badRequest, parseStripQuery, readStrip } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/**
 * GET: the numbers over the All orders stream: today against last week, by
 * hour, the status counts, busiest shops and governorates. Super admins only.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const query = parseStripQuery(request.url);
  if (!query.success) return badRequest(query.error);

  try {
    return NextResponse.json(await readStrip(createAdminClient(), query.data));
  } catch (error) {
    console.error("All orders numbers API error:", error);
    return NextResponse.json({ error: "Failed to load the numbers" }, { status: 500 });
  }
}
