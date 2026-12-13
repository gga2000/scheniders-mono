import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import {
    AUTO_SEND_SETTINGS_KEY,
    applyAutoSendPatch,
    autoSendPatchSchema,
    parseAutoSendSettings,
} from "@/lib/auto-send-settings";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { planLockedBody, shopHasFeature } from "@/lib/plan-gate";

export const dynamic = "force-dynamic";

let _supabaseAdmin: ReturnType<typeof createSupabaseServiceClient> | null = null;
const supabaseAdmin = () => (_supabaseAdmin ??= createSupabaseServiceClient());

async function readStored(tenantId: string): Promise<{ value: unknown; error: string | null }> {
    const { data, error } = await supabaseAdmin()
        .from("app_settings")
        .select("value")
        .eq("key", AUTO_SEND_SETTINGS_KEY)
        .eq("tenant_id", tenantId)
        .maybeSingle();
    return { value: data?.value ?? null, error: error?.message ?? null };
}

/**
 * GET /api/settings/auto-send
 * The caller's shop's automatic WhatsApp settings, every field filled in
 * (lib/auto-send-settings). Any member may read them.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    const stored = await readStored(caller.tenantId);
    if (stored.error) return NextResponse.json({ error: stored.error }, { status: 500 });
    return NextResponse.json(parseAutoSendSettings(stored.value));
}

/**
 * PUT /api/settings/auto-send
 * Change some of the caller's shop's settings (shop admins only). The body
 * holds only the fields that change; the others keep their stored value.
 */
async function handlePUT(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin");
    if (!caller.ok) return caller.response;

    const parsed = autoSendPatchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json({ error: "Invalid auto-send settings", issues: parsed.error.issues }, { status: 400 });
    }

    // Turning automatic sending on needs a plan that has it; turning it off,
    // and every other field, stays open on every plan.
    if (parsed.data.enabled === true) {
        const plan = await shopHasFeature(supabaseAdmin(), caller.tenantId, "whatsapp.auto");
        if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 500 });
        if (!plan.allowed) return NextResponse.json(planLockedBody("whatsapp.auto"), { status: 403 });
    }

    const stored = await readStored(caller.tenantId);
    if (stored.error) return NextResponse.json({ error: stored.error }, { status: 500 });
    const value = applyAutoSendPatch(stored.value, parsed.data);

    const { error } = await supabaseAdmin()
        .from("app_settings")
        .upsert(
            {
                key: AUTO_SEND_SETTINGS_KEY,
                tenant_id: caller.tenantId,
                value,
                updated_at: new Date().toISOString(),
            },
            { onConflict: "key,tenant_id" },
        );

    if (error) {
        console.error("[Settings] Failed to update auto-send:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(parseAutoSendSettings(value));
}

export const GET = withFailureReport("api/settings/auto-send GET", handleGET);
export const PUT = withFailureReport("api/settings/auto-send PUT", handlePUT);
