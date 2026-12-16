import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, requireAdminPermission } from "@/lib/api-auth";
import { pageKeySchema } from "@/lib/page-opens";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";

export const dynamic = "force-dynamic";

/**
 * POST /api/page-opens: one more open of a page by the signed-in staff
 * member today (build plan base: a new page nobody opens in its first two
 * weeks is fixed or folded into Merchants). The person is always the
 * session's, never the body's.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  const parsed = z.object({ page: pageKeySchema }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Not a page of this app." }, { status: 400 });

  try {
    const { error } = await createAdminClient().rpc("admin_note_page_open", { p_page: parsed.data.page, p_admin: admin.user.id });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Page open count error:", error);
    return NextResponse.json({ error: "Failed to count the page open" }, { status: 500 });
  }
}

/**
 * GET /api/page-opens?days=14: opens per page and person, with each page's
 * first day. Super admins only (update_settings): it shows who works where.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const days = z.coerce.number().int().min(1).max(120).default(14).safeParse(request.nextUrl.searchParams.get("days") ?? undefined);
  if (!days.success) return NextResponse.json({ error: "days must be a whole number from 1 to 120" }, { status: 400 });

  try {
    const db = createAdminClient();
    const { data, error } = await db.rpc("admin_page_open_counts", { p_days: days.data });
    if (error) throw error;
    const rows = z
      .array(z.object({ page: z.string(), admin_user_id: z.string(), opens: z.coerce.number(), first_day: z.string() }))
      .parse(data);
    const names = staffNames(await readStaffProfiles(db, [...new Set(rows.map((r) => r.admin_user_id))]));
    return NextResponse.json({
      days: days.data,
      opens: rows.map((r) => ({ ...r, name: names.get(r.admin_user_id) ?? null })),
    });
  } catch (error) {
    console.error("Page opens read error:", error);
    return NextResponse.json({ error: "Failed to read the page opens" }, { status: 500 });
  }
}
