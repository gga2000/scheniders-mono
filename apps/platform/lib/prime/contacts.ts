import { z } from "zod";
import { normalizeIraqiMobile, toLatinDigits } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { PRIME_CONTACTS_MAX, PRIME_CONTACT_NAME_MAX, PRIME_PICKUP_MESSAGE_MAX, type PrimeContact } from "@/lib/prime/pickup";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** An Iraqi mobile in its 07… form, or a branch's landline: 8 to 15 digits, nothing else. */
const phoneSchema = z.string().transform((raw, ctx) => {
    const phone = normalizeIraqiMobile(raw) ?? toLatinDigits(raw).replace(/[\s()+-]/g, "");
    if (/^\d{8,15}$/.test(phone)) return phone;
    ctx.addIssue({ code: "custom", message: "Invalid phone" });
    return z.NEVER;
});

export const primeContactsSchema = z.object({
    contacts: z.array(z.object({ name: z.string().trim().min(1).max(PRIME_CONTACT_NAME_MAX), phone: phoneSchema })).max(PRIME_CONTACTS_MAX),
    /** Null keeps the ready wording. */
    message: z.string().trim().min(1).max(PRIME_PICKUP_MESSAGE_MAX).nullable(),
});
export type PrimeContacts = { contacts: PrimeContact[]; message: string | null };

const storedContacts = z.array(z.object({ name: z.string(), phone: z.string() }));

/** The store's own Prime numbers and pickup wording; empty before it saves any. */
export async function loadPrimeContacts(db: ServiceDb, tenantId: string): Promise<PrimeContacts> {
    const { data, error } = await db.from("prime_contacts").select("contacts, pickup_message").eq("tenant_id", tenantId).maybeSingle();
    if (error) throw new Error(error.message);
    return { contacts: storedContacts.parse(data?.contacts ?? []), message: data?.pickup_message ?? null };
}

export async function savePrimeContacts(db: ServiceDb, tenantId: string, next: PrimeContacts, userId: string): Promise<void> {
    const { error } = await db
        .from("prime_contacts")
        .upsert({ tenant_id: tenantId, contacts: next.contacts, pickup_message: next.message, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: "tenant_id" });
    if (error) throw new Error(error.message);
}
