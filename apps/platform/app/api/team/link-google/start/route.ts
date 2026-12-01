import { verifyAccessToken, createSupabaseServiceClient } from "@/lib/supabase-server";
import { activeTenantRole } from "@/lib/auth/active-tenant-role";
import { linkTargetAllowed } from "@/lib/auth/link-target";
import { NextResponse } from "next/server";
import { newAccountLinkToken } from "@/lib/auth/account-link-token";
import { withFailureReport } from "@/lib/job-monitor";
import { billingLockRefusal } from "@/lib/billing/lock-refusal";
import { bearerStepUpSession, spendFreshProof, STEP_UP_REQUIRED, withSpentProof } from "@/lib/auth/step-up";
import { stepUpTokenOf } from "@/lib/auth/step-up-admin";

const TTL_MINUTES = 20;

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** Writes the bell line "a Google sign-in link was made for <member>", naming the admin who made it. False when it could not be written. */
async function noticeLinkMade(admin: ServiceDb, link: { tenantId: string; adminId: string; targetUserId: string; linkHash: string }): Promise<boolean> {
    const { data: people } = await admin.from("user_profiles").select("id, display_name, email").in("id", [link.adminId, link.targetUserId]);
    const nameOf = (id: string) => {
        const person = people?.find((p) => p.id === id);
        return person?.display_name?.trim() || person?.email || null;
    };
    const { error } = await admin.from("notifications").insert({
        tenant_id: link.tenantId,
        type: "team.google_link_made",
        category: "team",
        audience: "tenant",
        actor_name: nameOf(link.adminId) ?? "Automation",
        entity_type: "user",
        entity_id: link.targetUserId,
        entity_label: nameOf(link.targetUserId),
        payload: {},
        priority: "high",
        group_key: `google-link:${link.linkHash.slice(0, 16)}`,
    });
    return !error;
}

/**
 * Admin endpoint (Flow A): generate a single-use, short-lived link that lets an
 * EXISTING member attach their Google account. The admin sends the returned URL
 * to the employee; opening it signs them into their own account (via a
 * server-generated magic-link) and runs the Google link. Same auth user → all
 * data preserved. The admin proves it is them first (step-up, R4-AUTH-02): the
 * link signs its opener in as that member, so a stolen session must not be able
 * to mint one. Answers step_up_required (403) until the proof comes.
 */
async function handlePOST(request: Request) {
    try {
        const token = request.headers.get("Authorization")?.replace("Bearer ", "");
        if (!token) return NextResponse.json({ error: "Not authorized" }, { status: 401 });
        const { user, error: authError } = await verifyAccessToken(token);
        if (authError || !user) return NextResponse.json({ error: "Not authorized" }, { status: 401 });

        const admin = createSupabaseServiceClient();
        const body = await request.json().catch(() => ({}));
        const targetUserId = String(body.userId ?? "");
        if (!targetUserId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });

        // Resolve the admin's tenant + verify admin role.
        const { data: inviter } = await admin
            .from("user_profiles").select("current_tenant_id").eq("id", user.id).single();
        const tenantId = inviter?.current_tenant_id;
        if (!tenantId) return NextResponse.json({ error: "No workspace found" }, { status: 400 });

        // Admin of that tenant, with an active profile (F-087).
        if ((await activeTenantRole(user.id, tenantId)) !== "admin") {
            return NextResponse.json({ error: "Admins only" }, { status: 403 });
        }

        // The team page is locked while the store's bill is unpaid (Fermi A1).
        const locked = await billingLockRefusal(tenantId);
        if (locked) return locked;

        // The link signs its opener in as the target, so the target must be a
        // non-admin member of this store only (lib/auth/link-target).
        if (targetUserId === user.id || !(await linkTargetAllowed(admin, targetUserId, tenantId))) {
            return NextResponse.json(
                { error: "A Google link can only be made for a staff member who belongs to this workspace only." },
                { status: 403 },
            );
        }

        const session = bearerStepUpSession(request, user.id);
        const proof = session ? await spendFreshProof(admin, session, stepUpTokenOf(body)) : null;
        if (!proof) {
            return NextResponse.json(
                { error: "قبل ما نسوي رابط دخول لموظف، لازم نتأكد انه انت.", code: STEP_UP_REQUIRED },
                { status: 403 },
            );
        }

        return await withSpentProof(admin, proof, async () => {
            // A single-use token: the link carries it, the table only its hash.
            const { token: linkToken, hash } = newAccountLinkToken();
            const expiresAt = new Date(Date.now() + TTL_MINUTES * 60_000).toISOString();
            const { error: insertErr } = await admin.from("account_link_tokens").insert({
                token_hash: hash,
                target_user_id: targetUserId,
                tenant_id: tenantId,
                provider: "google",
                created_by: user.id,
                expires_at: expiresAt,
            });
            if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 400 });

            // The bell tells the store's admins a link was made, and by whom
            // (R4-AUTH-02). A link nobody was told of is undone, not kept.
            const noticed = await noticeLinkMade(admin, { tenantId, adminId: user.id, targetUserId, linkHash: hash });
            if (!noticed) {
                await admin.from("account_link_tokens").delete().eq("token_hash", hash);
                return NextResponse.json({ error: "Could not record the link" }, { status: 500 });
            }

            const origin = new URL(request.url).origin;
            const claimUrl = `${origin}/link-google/claim?token=${linkToken}`;
            return NextResponse.json({ success: true, claimUrl, expiresAt, expiresInMinutes: TTL_MINUTES });
        });
    } catch {
        return NextResponse.json({ error: "Unexpected error" }, { status: 500 });
    }
}

export const POST = withFailureReport("api/team/link-google/start POST", handlePOST);
