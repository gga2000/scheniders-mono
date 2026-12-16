import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { readShops } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/** GET: the shops the All stores filters can pick, busiest first. Super admins only. */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  try {
    return NextResponse.json({ shops: await readShops(createAdminClient()) });
  } catch (error) {
    console.error("All stores shops API error:", error);
    return NextResponse.json({ error: "Failed to load the shops" }, { status: 500 });
  }
}
