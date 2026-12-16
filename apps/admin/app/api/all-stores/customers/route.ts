import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { badRequest, parseCustomersQuery, readCustomers } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/**
 * GET: one page of every shop's customers as people (one person per phone,
 * joined by second numbers and "Same person"), sorted and filtered in the
 * database. Phones come half hidden. Super admins only.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const query = parseCustomersQuery(request.url);
  if (!query.success) return badRequest(query.error);

  try {
    return NextResponse.json(await readCustomers(createAdminClient(), query.data));
  } catch (error) {
    console.error("All customers API error:", error);
    return NextResponse.json({ error: "Failed to load the customers" }, { status: 500 });
  }
}
