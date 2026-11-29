import { z } from "zod";
import { env } from "@/lib/env";
import { fetchSharedAdAccounts, graphCall, graphUrl, MetaAdsError, type AdAccountChoice } from "@/lib/meta-ads";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/*
 * «Share with Fermi» (Ali's pick 1B, 2026-11-29). A merchant shares their ad
 * account with Fermi's own Meta business («View performance») instead of
 * pasting a token; Fermi reads it with one system-user token of its own.
 *
 * Anyone can share any account with Fermi, and an account id is no secret,
 * so a shop may claim a shared account only when its ads send people to that
 * shop's own store, and only while no other shop has it.
 */

export interface PartnerConfig {
    businessId: string;
    accessToken: string;
}

/** Fermi's business and its system-user token, or null while either is unset (the share way stays hidden). */
export function partnerConfig(): PartnerConfig | null {
    const businessId = env.META_PARTNER_BUSINESS_ID;
    const accessToken = env.META_PARTNER_ACCESS_TOKEN;
    return businessId && accessToken ? { businessId, accessToken } : null;
}

export type LinkKind = "token" | "partner";

/** The token that reads a shop's link: its own pasted token, or Fermi's for a shared account (null when sharing is switched off). */
export function linkToken(row: { link_kind: string; access_token: string | null }): string | null {
    if (row.link_kind === "partner") return partnerConfig()?.accessToken ?? null;
    return row.access_token;
}

const optionalLink = z.string().optional();

const creativeSchema = z.object({
    link_url: optionalLink,
    template_url: optionalLink,
    object_story_spec: z
        .object({
            link_data: z.object({ link: optionalLink }).optional(),
            template_data: z.object({ link: optionalLink }).optional(),
            video_data: z.object({ call_to_action: z.object({ value: z.object({ link: optionalLink }).optional() }).optional() }).optional(),
        })
        .optional(),
    asset_feed_spec: z.object({ link_urls: z.array(z.object({ website_url: optionalLink })).optional() }).optional(),
});

export type Creative = z.infer<typeof creativeSchema>;

/** Every web address a creative sends people to. */
export function creativeLinks(c: Creative): string[] {
    const story = c.object_story_spec;
    return [
        c.link_url,
        c.template_url,
        story?.link_data?.link,
        story?.template_data?.link,
        story?.video_data?.call_to_action?.value?.link,
        ...(c.asset_feed_spec?.link_urls ?? []).map((l) => l.website_url),
    ].filter((l): l is string => typeof l === "string" && l.length > 0);
}

/** A web link's host in lower case without www, or null for anything that is not an http(s) address. */
export function linkHost(link: string): string | null {
    if (!URL.canParse(link)) return null;
    const url = new URL(link);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.hostname.toLowerCase().replace(/^www\./, "");
}

/** The hosts a shop's store answers on: its subdomain of the store root domain and every verified domain, without www. */
export function storeHosts(slug: string, rootDomain: string | null | undefined, verifiedDomains: readonly string[]): Set<string> {
    const hosts = new Set<string>();
    const root = rootDomain?.split(":")[0]?.toLowerCase();
    if (root) hosts.add(`${slug.toLowerCase()}.${root}`);
    for (const d of verifiedDomains) hosts.add(d.toLowerCase().replace(/^www\./, ""));
    return hosts;
}

/** True when at least one ad sends people to one of the shop's hosts. */
export function adsPointToStore(links: readonly string[], hosts: ReadonlySet<string>): boolean {
    return links.some((l) => {
        const host = linkHost(l);
        return host !== null && hosts.has(host);
    });
}

const adsPageSchema = z.object({
    data: z.array(z.object({ creative: creativeSchema.optional() })),
    paging: z.object({ next: z.string().url().optional() }).optional(),
});

/** Ads read per shared account; the newest come first, and a shop's store link shows up in any of them. */
const MAX_AD_PAGES = 2;

/** The web links of an account's ads (read-only). */
async function fetchAdLinks(adAccountId: string, accessToken: string): Promise<string[]> {
    let url: string | null = graphUrl(
        `act_${adAccountId}/ads`,
        new URLSearchParams({ fields: "creative{link_url,template_url,object_story_spec,asset_feed_spec}", limit: "100" }),
    );
    const links: string[] = [];
    for (let page = 0; url && page < MAX_AD_PAGES; page++) {
        const parsed = adsPageSchema.safeParse(await graphCall(url, accessToken));
        if (!parsed.success) throw new MetaAdsError("Unexpected response from Meta API");
        for (const ad of parsed.data.data) if (ad.creative) links.push(...creativeLinks(ad.creative));
        url = parsed.data.paging?.next ?? null;
    }
    return links;
}

const meSchema = z.object({ id: z.string().regex(/^\d+$/) });

/** The system user behind Fermi's token. */
async function fetchSystemUserId(cfg: PartnerConfig): Promise<string> {
    const parsed = meSchema.safeParse(await graphCall(graphUrl("me", new URLSearchParams({ fields: "id" })), cfg.accessToken));
    if (!parsed.success) throw new MetaAdsError("Unexpected response from Meta API");
    return parsed.data.id;
}

/**
 * Gives Fermi's system user the «Analyze» task on a shared account, which a
 * share alone does not: the account comes to Fermi's business, not to its
 * users. Meta answers success when the user already has it. Changes no ads.
 */
async function grantRead(cfg: PartnerConfig, systemUserId: string, adAccountId: string): Promise<void> {
    await graphCall(
        graphUrl(`act_${adAccountId}/assigned_users`),
        cfg.accessToken,
        new URLSearchParams({ user: systemUserId, tasks: JSON.stringify(["ANALYZE"]), business: cfg.businessId }),
    );
}

/** At most this many unclaimed shared accounts are checked per look, each in parallel. */
const MAX_CHECKED_ACCOUNTS = 25;

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/**
 * The accounts shared with Fermi that this shop may claim: no other shop has
 * them, and their ads send people to this shop's store. An account Meta
 * refuses to show (unshared since, or still settling) is left out; when Meta
 * refuses every one, its first reason is thrown.
 */
export async function sharedAccountsForShop(db: ServiceDb, tenantId: string, cfg: PartnerConfig): Promise<AdAccountChoice[]> {
    const [tenant, domains, others] = await Promise.all([
        db.from("tenants").select("slug").eq("id", tenantId).maybeSingle(),
        db.from("tenant_domains").select("domain").eq("tenant_id", tenantId).eq("verified", true),
        db.from("meta_ads_connections").select("ad_account_id").neq("tenant_id", tenantId),
    ]);
    if (tenant.error) throw new Error(`Shared ad accounts: shop read failed: ${tenant.error.message}`);
    if (domains.error) throw new Error(`Shared ad accounts: domains read failed: ${domains.error.message}`);
    if (others.error) throw new Error(`Shared ad accounts: links read failed: ${others.error.message}`);
    const slug = tenant.data?.slug;
    if (!slug) return [];

    const hosts = storeHosts(slug, env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN, (domains.data ?? []).map((d) => d.domain));
    const taken = new Set((others.data ?? []).map((r) => r.ad_account_id));
    const open = (await fetchSharedAdAccounts(cfg.businessId, cfg.accessToken)).filter((a) => !taken.has(a.id)).slice(0, MAX_CHECKED_ACCOUNTS);
    if (open.length === 0) return [];

    const systemUserId = await fetchSystemUserId(cfg);
    const checked = await Promise.allSettled(
        open.map(async (account) => {
            await grantRead(cfg, systemUserId, account.id);
            return adsPointToStore(await fetchAdLinks(account.id, cfg.accessToken), hosts) ? account : null;
        }),
    );
    const refused = checked.filter((c): c is PromiseRejectedResult => c.status === "rejected");
    if (refused.length === checked.length) throw refused[0].reason;
    return checked.flatMap((c) => (c.status === "fulfilled" && c.value ? [c.value] : []));
}
