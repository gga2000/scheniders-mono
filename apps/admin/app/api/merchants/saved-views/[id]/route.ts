import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { forbidden, requireAdminFromRequest } from "@/lib/api-auth";
import { logAdminAction } from "@/lib/activity-logger";
import { hasPermission } from "@/lib/admin-permissions";
import { notAnId } from "@/lib/route-id";

export const dynamic = "force-dynamic";

const notFound = () => NextResponse.json({ error: "This view no longer exists." }, { status: 404 });

const ViewOwnerSchema = z.object({ id: z.string(), created_by: z.string(), name: z.string(), shared: z.boolean() });

/**
 * DELETE /api/merchants/saved-views/[id]: takes a saved view off the menu.
 * Its maker may; a view someone else made needs delete_any_saved_view
 * (super admins). A view that is gone, or another person's unshared view
 * (which the caller never sees), answers 404.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  try {
    const supabase = createAdminClient();
    const found = await supabase
      .from("admin_saved_views")
      .select("id, created_by, name, shared")
      .eq("id", id)
      .maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) return notFound();
    const view = ViewOwnerSchema.parse(found.data);

    const mine = view.created_by === admin.user.id;
    if (!mine && !view.shared) return notFound();
    if (!mine && !hasPermission(admin.role, "delete_any_saved_view")) return forbidden("delete_any_saved_view");

    const { data, error } = await supabase
      .from("admin_saved_views")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return notFound();

    await logAdminAction(admin, "delete_merchant_view", {
      details: { view_id: view.id, name: view.name, shared: view.shared, made_by: view.created_by },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Saved view delete error:", error);
    return NextResponse.json({ error: "Failed to delete the view" }, { status: 500 });
  }
}
