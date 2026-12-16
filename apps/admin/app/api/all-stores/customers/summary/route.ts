import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { readCustomersSummary } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/** GET: the numbers over the All customers list. Super admins only. */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  try {
    return NextResponse.json(await readCustomersSummary(createAdminClient()));
  } catch (error) {
    console.error("All customers numbers API error:", error);
    return NextResponse.json({ error: "Failed to load the numbers" }, { status: 500 });
  }
}
