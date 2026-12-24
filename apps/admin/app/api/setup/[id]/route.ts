import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { setupFactsSchema } from "@/lib/shop-setup";

export const dynamic = "force-dynamic";

/** GET: one shop's five set-up steps, read live while staff are on the phone. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "set_up_shops");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const { data, error } = await createAdminClient().rpc("admin_setup_facts", { _tenant: id });
  if (!error && data === null) return NextResponse.json({ error: "That shop was not found." }, { status: 404 });
  const parsed = error ? null : setupFactsSchema.safeParse(data);
  if (!parsed?.success) {
    console.error("[setup] facts read failed:", id, error?.message ?? parsed?.error.issues[0]);
    return NextResponse.json({ error: "Failed to read the shop's set-up" }, { status: 500 });
  }
  return NextResponse.json(parsed.data);
}
