import { after } from "next/server";
import { z } from "zod";
import { normalizeIraqiMobile, SHOP_NAME_MAX } from "@scheniders/shared";
import { isBusinessTypeId } from "@/lib/business-types";
import { reportOrderError } from "@/lib/order-telemetry";
import type { SignupHandover } from "@/lib/signup-handover";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * People who gave their WhatsApp number on the sign-up page (signup_starts).
 * Staff see those who left before the shop was made on the admin app's Trials
 * page, and send them a link that opens the form where they stopped. Never an
 * email or a password.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** What the page saves of a visit. */
export const signupStartSchema = z.object({
    id: z.uuid(),
    phone: z
        .string()
        .max(40)
        .transform((value, ctx) => {
            const mobile = normalizeIraqiMobile(value);
            if (mobile) return mobile;
            ctx.addIssue({ code: "custom", message: "Not an Iraqi mobile number" });
            return z.NEVER;
        }),
    name: z.string().trim().max(SHOP_NAME_MAX),
    slug: z.string().max(64),
    sells: z.array(z.string().max(40)).max(30).transform((ids) => [...new Set(ids.filter(isBusinessTypeId))]),
    city: z.string().trim().max(60),
});
export type SignupStart = z.infer<typeof signupStartSchema>;

/** False when it could not be saved; reported. */
export async function saveSignupStart(db: ServiceClient, start: SignupStart): Promise<boolean> {
    const { error } = await db.rpc("signup_start_save", {
        _id: start.id,
        _phone: start.phone,
        _shop_name: start.name,
        _slug: start.slug,
        _sells: start.sells,
        _city: start.city,
    });
    if (error) reportOrderError(new Error(`Sign-up start not saved: ${error.message}`), { operation: "signup-start-save" });
    return !error;
}

/** How long a come-back link opens the form filled in; the staff's list goes back as far. */
const LINK_DAYS = 30;

/**
 * The visit behind a come-back link. Null, and the form opens empty, when the
 * link is not one, is too old, or its shop is made already.
 */
export async function openSignupStart(id: string | null): Promise<{ id: string; answers: SignupHandover } | null> {
    if (!z.uuid().safeParse(id).success || id === null) return null;
    const { data, error } = await createSupabaseServiceClient()
        .from("signup_starts")
        .select("id, phone, shop_name, slug, sells, city")
        .eq("id", id)
        .is("finished_at", null)
        .gt("last_seen_at", new Date(Date.now() - LINK_DAYS * 86_400_000).toISOString())
        .maybeSingle();
    if (error) reportOrderError(new Error(`Sign-up start not read: ${error.message}`), { operation: "signup-start-open" });
    if (!data) return null;
    return {
        id: data.id,
        answers: { name: data.shop_name, phone: data.phone, slug: data.slug, sells: data.sells.filter(isBusinessTypeId), city: data.city ?? "" },
    };
}

/** The visit ended in a shop. After the response, and never a reason to fail the sign-up. */
export function finishSignupStartLater(db: ServiceClient, startId: string | undefined, tenantId: string): void {
    if (!startId) return;
    after(async () => {
        const { error } = await db
            .from("signup_starts")
            .update({ finished_at: new Date().toISOString(), tenant_id: tenantId })
            .eq("id", startId)
            .is("finished_at", null);
        if (error) reportOrderError(new Error(`Sign-up start not finished: ${error.message}`), { operation: "signup-start-finish" });
    });
}
