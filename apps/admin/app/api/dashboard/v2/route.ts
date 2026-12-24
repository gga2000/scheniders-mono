import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { readDashboardV2 } from "@/lib/dashboard-v2";
import { detailsFor } from "@/lib/staff-actions";

export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const dashboard = await readDashboardV2(createAdminClient());
    const viewer = { id: auth.user.id, role: auth.role };
    return NextResponse.json({
      ...dashboard,
      recentActivity: dashboard.recentActivity.map((row) => ({ ...row, details: detailsFor(viewer, row) })),
    });
  } catch (error) {
    console.error("Dashboard V2 error:", error);
    return NextResponse.json({ error: "Failed to fetch dashboard data" }, { status: 500 });
  }
}
