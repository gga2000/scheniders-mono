import { verifyAccessToken, createSupabaseServiceClient } from "@/lib/supabase-server";
import { activeTenantRole } from "@/lib/auth/active-tenant-role";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
    assertNotBlocked,
    blockedResponseBody,
    TenantBlockedError,
} from "@/lib/restrictions";
import { tenantMemberRoleFor } from "@/lib/tenant-member-role";
import { withFailureReport } from "@/lib/job-monitor";
import { billingLockRefusal } from "@/lib/billing/lock-refusal";
import { teamAddRefusal } from "@/lib/team-invite-limit";
import { isTeamLimitError, teamLimitResponse } from "@/lib/team-invites";
import { bearerStepUpSession, withSpentProof } from "@/lib/auth/step-up";
import { adminStepUpRequired, proofToGiveRole } from "@/lib/auth/step-up-admin";
import { emailUnprovenRefusal } from "@/lib/auth/unproven-email";
import { isEmailUnproven } from "@/lib/email-unproven";

const createUserSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(8).max(72),
    displayName: z.string().trim().max(80).optional(),
    // Same allowlist as /api/team/invite: a tenant admin must never be able to
    // mint a platform-level role such as super_admin.
    role: z.enum(["admin", "employee", "viewer"]).optional(),
    tenantId: z.string().uuid().optional(),
    /** From /api/auth/step-up: a login made as admin needs the admin's fresh proof. */
    step_up_token: z.string().min(1).max(200).optional(),
});

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

interface NewMember {
    email: string;
    password: string;
    name: string;
    role: "admin" | "employee" | "viewer" | undefined;
    tenantId: string;
    invitedBy: string;
}

async function handlePOST(request: Request) {
    try {
        // Verify the requesting user via access token
        const authHeader = request.headers.get('Authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) {
            return NextResponse.json({ error: "سجّل دخول من جديد وجرّب مرة ثانية." }, { status: 401 });
        }

        const { user, error: authError } = await verifyAccessToken(token);
        if (authError || !user) {
            return NextResponse.json({ error: "سجّل دخول من جديد وجرّب مرة ثانية." }, { status: 401 });
        }

        const supabaseAdmin = createSupabaseServiceClient();

        const parsed = createUserSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
            const field = parsed.error.issues[0]?.path[0];
            const message =
                field === "password"
                    ? "كلمة المرور لازم تكون 8 أحرف على الأقل"
                    : field === "role"
                      ? "Invalid role"
                      : "اكتب البريد الإلكتروني وكلمة المرور";
            return NextResponse.json({ error: message }, { status: 400 });
        }
        const { email: normalizedEmail, password, role, tenantId, step_up_token: stepUpToken } = parsed.data;
        const name = parsed.data.displayName || normalizedEmail.split("@")[0];

        // Resolve tenant: use provided tenantId or fall back to inviting user's tenant
        let resolvedTenantId = tenantId;
        if (!resolvedTenantId) {
            const { data: inviterProfile } = await supabaseAdmin
                .from("user_profiles")
                .select("current_tenant_id")
                .eq("id", user.id)
                .single();
            resolvedTenantId = inviterProfile?.current_tenant_id;
        }

        if (!resolvedTenantId) {
            return NextResponse.json({ error: "ما لكينا المتجر" }, { status: 400 });
        }

        // Check tenant-scoped admin role (not global user_profiles.role), from
        // an active membership AND an active profile (F-087).
        if ((await activeTenantRole(user.id, resolvedTenantId)) !== "admin") {
            return NextResponse.json({ error: "هذا الشي بس لمدير المتجر" }, { status: 403 });
        }
        if (isEmailUnproven(user)) return emailUnprovenRefusal();

        // Tenant pause guard — blocks team invites when admin has paused the merchant.
        try {
            await assertNotBlocked(resolvedTenantId, "team_invites");
        } catch (err) {
            if (err instanceof TenantBlockedError) {
                return NextResponse.json(blockedResponseBody(err), { status: 423 });
            }
            throw err;
        }

        const locked = await billingLockRefusal(resolvedTenantId);
        if (locked) return locked;

        // The seat cap is enforced by the database when the membership is
        // written (team_seat_guard). Checked first too, so a full team never
        // creates a login only to delete it again.
        const { data: seats, error: seatsError } = await supabaseAdmin.rpc("team_seats", {
            _tenant_id: resolvedTenantId,
        });
        if (seatsError) throw new Error(`team_seats failed: ${seatsError.message}`);
        const seatCount = seats as { limit: number | null; used: number } | null;
        if (seatCount && seatCount.limit !== null && seatCount.used >= seatCount.limit) {
            return teamLimitResponse();
        }

        const tooMany = await teamAddRefusal(resolvedTenantId, normalizedEmail);
        if (tooMany) return tooMany;

        // A login made as admin is a new admin of the store: the admin making
        // it proves it is them first (lib/auth/step-up-admin.ts).
        const proof = await proofToGiveRole(supabaseAdmin, bearerStepUpSession(request, user.id), role ?? "employee", stepUpToken);
        if (!proof) return adminStepUpRequired();
        return await withSpentProof(supabaseAdmin, proof, () =>
            createMember(supabaseAdmin, { email: normalizedEmail, password, name, role, tenantId: resolvedTenantId, invitedBy: user.id }),
        );
    } catch (err) {
        console.error("[create-user] unexpected error:", err);
        return NextResponse.json({ error: "صار خطأ مو متوقع. جرّب مرة ثانية." }, { status: 500 });
    }
}

/**
 * The login, its profile and its membership. A failure part way undoes the
 * login, so no orphan is left that the admin can neither see nor reuse.
 */
async function createMember(supabaseAdmin: ServiceClient, member: NewMember): Promise<NextResponse> {
    const { email: normalizedEmail, password, name, role, tenantId: resolvedTenantId } = member;
    const { data, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        user_metadata: {
            display_name: name,
        },
    });

    if (createError) {
        // The login already exists (maybe in another store). Never attach an
        // existing account to this store from here: that person has to be
        // invited by email so they accept it themselves.
        if (createError.code === "email_exists") {
            return NextResponse.json(
                { error: "هذا الإيميل مسجّل من قبل. استعمل دعوة بالإيميل بداله." },
                { status: 409 },
            );
        }
        return NextResponse.json({ error: createError.message }, { status: 400 });
    }

    const newUserId = data.user?.id;
    if (!newUserId) {
        return NextResponse.json({ error: "صار خطأ مو متوقع. جرّب مرة ثانية." }, { status: 500 });
    }

    const profileRole = role ?? "employee";

    // No database trigger creates the profile row for a new login, so it is
    // written here. The membership below has a foreign key to it.
    const { error: profileError } = await supabaseAdmin.from("user_profiles").upsert({
        id: newUserId,
        email: normalizedEmail,
        role: profileRole,
        display_name: name,
        is_active: true,
        current_tenant_id: resolvedTenantId,
    });

    // The membership grants access through RLS; its role is admin |
    // employee | viewer (tenant_members_role_check), never a platform role.
    const { error: memberError } = profileError
        ? { error: null }
        : await supabaseAdmin.from("tenant_members").insert({
              tenant_id: resolvedTenantId,
              user_id: newUserId,
              role: tenantMemberRoleFor(profileRole),
              invited_by: member.invitedBy,
              status: "active",
              joined_at: new Date().toISOString(),
          });

    // A login with no profile or no membership reaches no store data, so
    // this is a failure: undo the login rather than leave an orphan the
    // admin cannot see or reuse.
    if (profileError || memberError) {
        console.error("[create-user] provisioning failed:", (profileError ?? memberError)?.message);
        await supabaseAdmin.from("user_profiles").delete().eq("id", newUserId);
        const { error: rollbackError } = await supabaseAdmin.auth.admin.deleteUser(newUserId);
        if (rollbackError) {
            console.error("[create-user] rollback failed:", rollbackError.message);
        }
        if (isTeamLimitError(memberError)) return teamLimitResponse();
        return NextResponse.json({ error: "ما كدرنا نضيف العضو. جرّب مرة ثانية." }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId: newUserId });
}

export const POST = withFailureReport("api/auth/create-user POST", handlePOST);
