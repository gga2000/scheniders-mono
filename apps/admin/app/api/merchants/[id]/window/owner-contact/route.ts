import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { staffRateLimit } from "@/lib/staff-rate-limit";
import { readWindowOwner } from "@/lib/window-owner";
import { OwnerContactAnswerSchema, OwnerContactBodySchema, stepRefusal } from "@/lib/shop-window-steps";

export const dynamic = "force-dynamic";

type AdminDb = ReturnType<typeof createAdminClient>;

const FAILED = "Nothing was changed. Try again.";

/**
 * POST {field, value, reason, dry_run, shared_ok}: change the shop owner's
 * phone or login email (package 3, idea 26). Super admins only (Ali).
 *
 * A dry run checks the new value and lists other shops that already use the
 * phone; the window shows them before the staff member confirms. The phone
 * is the shop's contact number (tenants.contact_phone): merchants sign in by
 * email, so it moves no login. The email moves the owner's login: the auth
 * account first (allowed once by auth_contact_writes, as the signup fix
 * does), then admin_change_owner_contact checks it moved and saves the
 * profile's and the shop's copies with the staff log line. When that save
 * fails, the login goes back to the old email.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPermission(request, "change_owner_login");
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = OwnerContactBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const body = parsed.data;
  if (!body.dry_run) {
    const limited = await staffRateLimit(admin.user.id, "owner-contact");
    if (limited) return limited;
  }

  const supabase = createAdminClient();
  const value = body.field === "email" ? body.value.toLowerCase() : body.value;
  const owner = body.field === "email" ? await readWindowOwner(supabase, id) : null;
  if (owner === "failed") return NextResponse.json({ error: FAILED }, { status: 500 });
  if (body.field === "email" && !owner) {
    return NextResponse.json({ error: "This shop has no owner login to change." }, { status: 409 });
  }

  const call = (dryRun: boolean) =>
    supabase.rpc("admin_change_owner_contact", {
      p_tenant_id: id,
      p_admin_id: admin.user.id,
      p_field: body.field,
      p_value: value,
      p_reason: body.reason,
      p_shared_ok: body.shared_ok,
      p_dry_run: dryRun,
      p_owner_id: owner?.userId ?? null,
    });

  // The phone, or a check: one call does it all.
  if (body.field === "phone" || body.dry_run) {
    if (body.field === "email" && owner && owner.email === value) {
      return NextResponse.json({ error: "That is already the owner's login email." }, { status: 409 });
    }
    if (body.field === "email") {
      const taken = await emailTaken(supabase, value, owner?.userId ?? null);
      if (taken === "failed") return NextResponse.json({ error: FAILED }, { status: 500 });
      if (taken) return NextResponse.json({ error: "Another login already uses this email." }, { status: 409 });
    }
    const { data, error } = await call(body.dry_run);
    return answer(id, data, error);
  }

  // The email, for real. The checks first, so a refused value never touches the login.
  if (!owner) return NextResponse.json({ error: FAILED }, { status: 500 });
  const check = await call(true);
  if (check.error) return answer(id, check.data, check.error);
  if (owner.email === value) return NextResponse.json({ error: "That is already the owner's login email." }, { status: 409 });
  const taken = await emailTaken(supabase, value, owner.userId);
  if (taken === "failed") return NextResponse.json({ error: FAILED }, { status: 500 });
  if (taken) return NextResponse.json({ error: "Another login already uses this email." }, { status: 409 });

  const moved = await moveLogin(supabase, owner.userId, value);
  if (!moved.ok) {
    console.error("[window/owner-contact] login not moved:", id, moved.message);
    return NextResponse.json({ error: FAILED }, { status: 502 });
  }
  const { data, error } = await call(false);
  if (error && owner.email) {
    // The copies and the log did not save: the login goes back, so the shop never half changes.
    const back = await moveLogin(supabase, owner.userId, owner.email);
    if (!back.ok) {
      console.error("[window/owner-contact] login NOT moved back after a failed save:", id, owner.userId, back.message);
      return NextResponse.json(
        { error: `The login moved to ${value} but the shop's copies did not. Ask a developer to check this shop.` },
        { status: 500 },
      );
    }
  }
  return answer(id, data, error);
}

function answer(id: string, data: unknown, error: { code?: string; message?: string } | null) {
  const refusal = stepRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  const parsed = OwnerContactAnswerSchema.safeParse(data);
  if (error || !parsed.success) {
    console.error("[window/owner-contact] failed:", id, error?.message ?? parsed.error?.message);
    return NextResponse.json({ error: FAILED }, { status: 500 });
  }
  if (!parsed.data.success && parsed.data.error === "phone_on_other_shops") {
    return NextResponse.json({ error: "This phone is on other shops.", shared_with: parsed.data.shared_with ?? [] }, { status: 409 });
  }
  return NextResponse.json(parsed.data);
}

/** Whether another login already uses this email (auth_email_in_use). */
async function emailTaken(supabase: AdminDb, email: string, except: string | null): Promise<boolean | "failed"> {
  const { data, error } = await supabase.rpc("auth_email_in_use", { p_email: email, p_except_user_id: except });
  if (error || typeof data !== "boolean") {
    console.error("[window/owner-contact] email check failed:", error?.message ?? "no answer");
    return "failed";
  }
  return data;
}

/** Moves the owner's login to `email`, allowed once; an allowance the move did not spend is taken back. */
async function moveLogin(supabase: AdminDb, userId: string, email: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error: allowError } = await supabase.from("auth_contact_writes").insert({ user_id: userId, kind: "email" });
  if (allowError) return { ok: false, message: `not allowed: ${allowError.message}` };
  const { error } = await supabase.auth.admin.updateUserById(userId, { email, email_confirm: true });
  if (!error) return { ok: true };
  const { error: unspent } = await supabase.from("auth_contact_writes").delete().eq("user_id", userId).eq("kind", "email");
  return { ok: false, message: `${error.message}${unspent ? ` (allowance left: ${unspent.message})` : ""}` };
}
