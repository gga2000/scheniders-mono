import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { forbidden, requireAdminPermission } from "@/lib/api-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { logAdminActivityBatch } from "@/lib/activity-logger";
import { staffRateLimit } from "@/lib/staff-rate-limit";
import {
  BulkOwnerSchema,
  OWNER_ROLES,
  ownerName,
  sortOwnerChoices,
  type OwnerChoice,
} from "@/lib/support-owners";

export const dynamic = "force-dynamic";

/*
 * The merchants bulk bar's "Assign owner": the same owner the support desk
 * shows (support_shop_owners, one support person a shop), set for many shops
 * at once. A step on many shops, so it asks for bulk_action, and it hands out
 * support work, so it asks for handle_support as well.
 */

/**
 * GET /api/support/owner/bulk — who the picker offers: active support staff
 * and super admins, each with how many shops they own now. One count a person
 * (a head count, so no row limit cuts it short); the team is a handful.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "bulk_action");
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth.role, "handle_support"))
    return forbidden("handle_support");

  try {
    const supabase = createAdminClient();
    const team = await supabase
      .from("admin_users")
      .select("user_id, display_name, email")
      .eq("is_active", true)
      .in("admin_role", [...OWNER_ROLES]);
    if (team.error) throw team.error;
    const rows = (team.data ?? []) as {
      user_id: string;
      display_name: string | null;
      email: string | null;
    }[];

    const staff = await Promise.all(
      rows.map(async (row): Promise<OwnerChoice> => {
        const owned = await supabase
          .from("support_shop_owners")
          .select("tenant_id", { count: "exact", head: true })
          .eq("admin_id", row.user_id);
        if (owned.error) throw owned.error;
        return {
          id: row.user_id,
          name: ownerName(row),
          shops: owned.count ?? 0,
        };
      }),
    );
    return NextResponse.json({ staff: sortOwnerChoices(staff) });
  } catch (error) {
    console.error("Support owners API error:", error);
    return NextResponse.json(
      { error: "Failed to load the support team" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/support/owner/bulk {tenantIds, adminId} — the ticked shops get
 * this owner. There is no "no owner": support_onboard_shops gives every
 * unowned shop an owner within minutes. All or nothing: one
 * write for every shop, then one staff log row a shop.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "bulk_action");
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth.role, "handle_support"))
    return forbidden("handle_support");
  const limited = await staffRateLimit(auth.user.id, "bulk");
  if (limited) return limited;

  const parsed = BulkOwnerSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const tenantIds = [...new Set(parsed.data.tenantIds)];
  const { adminId } = parsed.data;

  try {
    const supabase = createAdminClient();

    const owner = await supabase
      .from("admin_users")
      .select("user_id, display_name, email")
      .eq("user_id", adminId)
      .eq("is_active", true)
      .in("admin_role", [...OWNER_ROLES])
      .maybeSingle();
    if (owner.error) throw owner.error;
    if (!owner.data) {
      return NextResponse.json(
        {
          error:
            "This person cannot own shops: pick active support staff or a super admin.",
        },
        { status: 409 },
      );
    }
    const ownerLabel = ownerName(
      owner.data as { display_name: string | null; email: string | null },
    );

    const shops = await supabase
      .from("tenants")
      .select("id")
      .in("id", tenantIds);
    if (shops.error) throw shops.error;
    const found = new Set(
      ((shops.data ?? []) as { id: string }[]).map((s) => s.id),
    );
    const missing = tenantIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      return NextResponse.json(
        {
          error: `${missing.length === 1 ? "1 picked shop no longer exists" : `${missing.length} picked shops no longer exist`}. Nothing was changed.`,
          missing,
        },
        { status: 404 },
      );
    }

    const now = new Date().toISOString();
    const write = await supabase.from("support_shop_owners").upsert(
      tenantIds.map((tenantId) => ({
        tenant_id: tenantId,
        admin_id: adminId,
        assigned_at: now,
        assigned_by: auth.user.id,
      })),
      { onConflict: "tenant_id" },
    );
    if (write.error) throw write.error;

    await logAdminActivityBatch({
      adminUserId: auth.user.id,
      actorEmail: auth.user.email ?? null,
      tenantIds,
      action: "support_shop_assigned",
      details: { admin_id: adminId, admin_name: ownerLabel },
    });
    return NextResponse.json({ success: true, affected: tenantIds.length });
  } catch (error) {
    console.error("Support bulk owner error:", error);
    return NextResponse.json(
      { error: "Failed to set the owner" },
      { status: 500 },
    );
  }
}
