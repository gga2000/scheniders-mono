import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { readMyCallsDue } from "@/lib/my-calls-due";

export const dynamic = "force-dynamic";

/**
 * GET /api/merchants/calls-due — how many of the signed-in person's shops
 * have a support call due today or late: the badge on the Merchants
 * toolbar's "My calls due" flag. Same read as GET /api/support/tasks.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "handle_support");
  if (admin instanceof NextResponse) return admin;

  try {
    const shops = await readMyCallsDue(createAdminClient(), admin.user.id);
    return NextResponse.json({ count: shops.length });
  } catch (error) {
    console.error("Merchants calls due API error:", error);
    return NextResponse.json({ error: "Failed to load your calls due" }, { status: 500 });
  }
}
