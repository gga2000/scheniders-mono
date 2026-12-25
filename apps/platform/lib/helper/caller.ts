import * as Sentry from "@sentry/nextjs";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import type { RequestCaller } from "@/lib/auth/require-request-caller";
import type { McpCaller } from "@/lib/mcp/caller";
import type { HelperChange } from "@/lib/helper/protocol";

type SignedIn = Extract<RequestCaller, { ok: true }>;

/**
 * The signed-in person as the shop tools know a caller. `db` carries their own
 * token, so every read and write runs under the database's rules for them.
 */
export function helperCaller(request: Request, caller: SignedIn): McpCaller {
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    return {
        userId: caller.userId,
        email: caller.email ?? null,
        displayName: caller.email ?? "Fermi",
        tenantId: caller.tenantId,
        role: caller.role,
        clientId: "fermi-helper",
        db: createSupabaseServerClientWithToken(token),
        token,
        appUrl: new URL(request.url).origin,
        // The routes refuse a locked store before they get here.
        billingLocked: false,
    };
}

/** Writes an approved change to the shop's activity log, under the person who tapped it. */
export async function logHelperChange(caller: McpCaller, change: HelperChange): Promise<void> {
    const { error } = await caller.db.from("activity_logs").insert({
        user_id: caller.userId,
        user_email: caller.email,
        tenant_id: caller.tenantId,
        action: "helper.change",
        entity_type: "helper",
        entity_id: null,
        details: { source: "fermi_helper", ...change },
        user_agent: "fermi-helper",
    });
    if (error) Sentry.captureException(new Error(`Helper change log failed: ${error.message}`), { extra: { kind: change.kind } });
}
