import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@scheniders/supabase";
import { env } from "@/lib/env";
import { buildStorefrontUrl, pickPrimaryDomain } from "@/lib/storefront-url";

/**
 * The address this store's shoppers know, with no slash at its end: its own
 * verified domain, else its name under Fermi's. For a link a server route
 * hands out; `host` is where the merchant app itself was asked.
 */
export async function loadStorefrontAddress(db: SupabaseClient<Database>, tenantId: string, host: string): Promise<string> {
    const [tenant, domains] = await Promise.all([
        db.from("tenants").select("slug").eq("id", tenantId).single(),
        db.from("tenant_domains").select("domain, created_at").eq("tenant_id", tenantId).eq("verified", true),
    ]);
    if (tenant.error) throw new Error(`Store address: shop read failed: ${tenant.error.message}`);
    if (domains.error) throw new Error(`Store address: domains read failed: ${domains.error.message}`);
    return buildStorefrontUrl({
        slug: tenant.data.slug,
        customDomain: pickPrimaryDomain(domains.data),
        rootDomain: env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN,
        hostname: host,
    }).replace(/\/$/, "");
}
