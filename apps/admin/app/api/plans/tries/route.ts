import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/activity-logger";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest, requireAdminPermission } from "@/lib/api-auth";
import { tryAnswerSchema } from "@/lib/plan-control";

export const dynamic = "force-dynamic";

const startSchema = z.object({
  tenant_id: z.uuid(),
  key: z.string().min(1).max(60),
  on: z.boolean().default(true),
  days: z.number().int().min(1).max(30),
  note: z.string().trim().max(300).optional(),
});

const endSchema = z.object({ id: z.uuid() });

/**
 * Try a tool on a few shops (build plan idea 28): the tool is on for that
 * shop only, until its end date (30 days at most), whatever its plan says.
 *   GET    — any admin: the tools a shop is trying now (?tenant=), for the
 *            "trying" chip in the shop window.
 *   POST   — start one (admin_feature_override_set).
 *   DELETE — end one early (admin_feature_override_end).
 */
const tenantSchema = z.uuid();

export async function GET(request: NextRequest) {
  const admin = await requireAdminFromRequest(request);
  if (admin instanceof NextResponse) return admin;

  const tenant = tenantSchema.safeParse(request.nextUrl.searchParams.get("tenant"));
  if (!tenant.success) return NextResponse.json({ error: "Name the shop." }, { status: 400 });

  try {
    const now = new Date().toISOString();
    const { data, error } = await createAdminClient()
      .from("shop_feature_overrides")
      .select("feature_key, is_on, ends_at")
      .eq("tenant_id", tenant.data)
      .is("closed_at", null)
      .lte("starts_at", now)
      .gt("ends_at", now)
      .order("ends_at");
    if (error) throw error;
    return NextResponse.json({ tries: data ?? [] });
  } catch (error) {
    console.error("Tool tries read error:", error);
    return NextResponse.json({ error: "Failed to load the tools this shop is trying" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = startSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Name the shop, the tool and the days." }, { status: 400 });
  const { tenant_id, key, on, days, note } = parsed.data;

  try {
    const { data, error } = await createAdminClient().rpc("admin_feature_override_set", {
      p_actor: admin.user.id,
      p_tenant_id: tenant_id,
      p_key: key,
      p_on: on,
      p_days: days,
      p_note: note ?? null,
    });
    if (error) throw error;
    const answer = tryAnswerSchema.parse(data);
    if (answer.success) {
      await logAdminAction(admin, "tool_try_on", { tenantId: tenant_id, details: { key, on, days, note: note ?? null } });
    }
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Tool try start error:", error);
    return NextResponse.json({ error: "Failed to start the try" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const admin = await requireAdminPermission(request, "update_settings");
  if (admin instanceof NextResponse) return admin;

  const parsed = endSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Name the try to end." }, { status: 400 });

  try {
    const { data, error } = await createAdminClient().rpc("admin_feature_override_end", {
      p_actor: admin.user.id,
      p_override_id: parsed.data.id,
    });
    if (error) throw error;
    const answer = z
      .union([
        z.object({ success: z.literal(true), tenant_id: z.string(), key: z.string() }),
        z.object({ success: z.literal(false), error: z.string() }),
      ])
      .parse(data);
    if (answer.success) {
      await logAdminAction(admin, "tool_try_end", { tenantId: answer.tenant_id, details: { key: answer.key } });
    }
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Tool try end error:", error);
    return NextResponse.json({ error: "Failed to end the try" }, { status: 500 });
  }
}
