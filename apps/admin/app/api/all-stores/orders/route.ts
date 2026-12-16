import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { badRequest, parseOrdersQuery, readOrders } from "@/lib/all-stores-server";

export const dynamic = "force-dynamic";

/**
 * GET: one page of every shop's orders, newest first (build plan package 5,
 * idea 31). Phones come half hidden. Super admins only.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const query = parseOrdersQuery(request.url);
  if (!query.success) return badRequest(query.error);

  try {
    return NextResponse.json(await readOrders(createAdminClient(), query.data));
  } catch (error) {
    console.error("All orders API error:", error);
    return NextResponse.json({ error: "Failed to load the orders" }, { status: 500 });
  }
}
