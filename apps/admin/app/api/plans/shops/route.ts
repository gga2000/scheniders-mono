import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { CUSTOMER_SHOP } from "@/lib/customer-shops";

export const dynamic = "force-dynamic";

/**
 * GET /api/plans/shops?q=: up to 8 open shops by name or number, for the
 * "Also on for" box. The demo store and stores built for leads are left out:
 * neither can try a tool.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length === 0) return NextResponse.json({ shops: [] });

  try {
    let query = createAdminClient()
      .from("tenants")
      .select("id, display_id, business_name, plan")
      .match(CUSTOMER_SHOP)
      .in("status", ["trial", "active"])
      .order("created_at", { ascending: false })
      .limit(8);
    const number = /^#?(\d{3,})$/.exec(q)?.[1];
    // Commas and brackets would break the filter; a name keeps only what matters.
    query = number ? query.eq("display_id", Number(number)) : query.ilike("business_name", `%${q.replace(/[%_,()]/g, " ")}%`);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({
      shops: (data ?? []).map((s) => ({ tenant_id: s.id, display_id: s.display_id, name: s.business_name, plan: s.plan })),
    });
  } catch (error) {
    console.error("Plans shop search error:", error);
    return NextResponse.json({ error: "Failed to find shops" }, { status: 500 });
  }
}
