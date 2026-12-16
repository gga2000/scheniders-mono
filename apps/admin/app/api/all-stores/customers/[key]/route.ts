import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { readCustomer } from "@/lib/all-stores-server";
import { notAnId } from "@/lib/route-id";

export const dynamic = "force-dynamic";

/**
 * GET: one person across every shop: their orders in time order, what they
 * spent at each shop, their numbers half hidden. Super admins only.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const { key } = await params;
  const missing = notAnId(key);
  if (missing) return missing;

  try {
    const person = await readCustomer(createAdminClient(), key);
    if (person === null) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(person);
  } catch (error) {
    console.error("Customer API error:", error);
    return NextResponse.json({ error: "Failed to load the customer" }, { status: 500 });
  }
}
