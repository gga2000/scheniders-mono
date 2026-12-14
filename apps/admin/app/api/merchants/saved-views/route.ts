import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, type AdminContext } from "@/lib/api-auth";
import { logAdminAction } from "@/lib/activity-logger";
import { hasPermission } from "@/lib/admin-permissions";
import { firstSaveAnswer, savedBefore, staleTabWords } from "@/lib/saved-once";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import {
  CreateSavedViewSchema,
  SAVED_VIEW_COLUMNS,
  SavedViewRowSchema,
  type SavedViewRow,
  type SavedViewsAnswer,
  type TeamSavedView,
} from "@/lib/saved-views";

export const dynamic = "force-dynamic";

/** More views than anyone keeps; the menu is a short list. */
const VIEWS_READ_MAX = 300;

/** A row as the menu reads it, for the signed-in person. */
function asTeamView(row: SavedViewRow, admin: AdminContext, names: Map<string, string>): TeamSavedView {
  const mine = row.created_by === admin.user.id;
  return {
    ...row,
    creator_name: names.get(row.created_by) ?? null,
    mine,
    can_delete: mine || hasPermission(admin.role, "delete_any_saved_view"),
  };
}

/**
 * GET /api/merchants/saved-views: the views shared with the team and the
 * signed-in person's own, oldest first, each with its maker's name. Every
 * staff member reads the Merchants list, so every one reads its views.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("admin_saved_views")
      .select(SAVED_VIEW_COLUMNS)
      .or(`shared.eq.true,created_by.eq.${admin.user.id}`)
      .order("created_at", { ascending: true })
      .limit(VIEWS_READ_MAX);
    if (error) throw error;

    const rows = z.array(SavedViewRowSchema).safeParse(data ?? []);
    if (!rows.success) {
      const where = rows.error.issues[0]?.path.join(".") || "root";
      throw new Error(`admin_saved_views returned a row this app cannot read (at ${where})`);
    }
    const names = staffNames(await readStaffProfiles(supabase, rows.data.map((row) => row.created_by)));
    const answer: SavedViewsAnswer = { views: rows.data.map((row) => asTeamView(row, admin, names)) };
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Saved views read error:", error);
    return NextResponse.json({ error: "Failed to read the saved views" }, { status: 500 });
  }
}

/**
 * POST /api/merchants/saved-views {name, filters, shared, request_id}: keeps
 * the list's filters under a name, for the team or for the caller alone. A
 * repeat of one save (same request id) answers the first view.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  const parsed = CreateSavedViewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: staleTabWords(parsed.error) ?? "A view needs a name of 60 characters or fewer.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("admin_saved_views")
      .insert({
        created_by: admin.user.id,
        name: parsed.data.name,
        filters: parsed.data.filters,
        shared: parsed.data.shared,
        request_id: parsed.data.request_id,
      })
      .select(SAVED_VIEW_COLUMNS)
      .single();

    // Saved before: a press again after a lost answer gets the first view.
    if (savedBefore(error, "admin_saved_views")) {
      return firstSaveAnswer(supabase, "admin_saved_views", "view", parsed.data.request_id, {
        column: "created_by",
        id: admin.user.id,
      });
    }
    if (error) throw error;
    const row = SavedViewRowSchema.parse(data);

    await logAdminAction(admin, "save_merchant_view", {
      details: { view_id: row.id, name: row.name, shared: row.shared },
    });
    return NextResponse.json({ view: row }, { status: 201 });
  } catch (error) {
    console.error("Saved view save error:", error);
    return NextResponse.json({ error: "Failed to save the view" }, { status: 500 });
  }
}
