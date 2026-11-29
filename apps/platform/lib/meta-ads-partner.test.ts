import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordingSupabase, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

const env: Record<string, string | undefined> = {};
vi.mock("@/lib/env", () => ({ env }));

const { adsPointToStore, creativeLinks, linkHost, linkToken, partnerConfig, sharedAccountsForShop, storeHosts } = await import("./meta-ads-partner");
const { MetaAdsError } = await import("./meta-ads");

const PARTNER = { businessId: "123456789", accessToken: "p".repeat(40) };

beforeEach(() => {
    env.META_PARTNER_BUSINESS_ID = PARTNER.businessId;
    env.META_PARTNER_ACCESS_TOKEN = PARTNER.accessToken;
    env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN = "usefermi.com";
});
afterEach(() => {
    vi.unstubAllGlobals();
    resetRecording();
});

describe("partnerConfig and linkToken", () => {
    it("is off until both the business id and the token are set", () => {
        expect(partnerConfig()).toEqual(PARTNER);
        env.META_PARTNER_ACCESS_TOKEN = undefined;
        expect(partnerConfig()).toBeNull();
    });

    it("reads a pasted link with its own token and a shared one with Fermi's", () => {
        expect(linkToken({ link_kind: "token", access_token: "own-token" })).toBe("own-token");
        expect(linkToken({ link_kind: "partner", access_token: null })).toBe(PARTNER.accessToken);
        env.META_PARTNER_BUSINESS_ID = undefined;
        expect(linkToken({ link_kind: "partner", access_token: null })).toBeNull();
    });
});

describe("where ads send people", () => {
    it("collects links from every creative shape Meta uses", () => {
        expect(
            creativeLinks({
                link_url: "https://a.example",
                object_story_spec: {
                    link_data: { link: "https://b.example" },
                    video_data: { call_to_action: { value: { link: "https://c.example" } } },
                },
                asset_feed_spec: { link_urls: [{ website_url: "https://d.example" }, {}] },
            }),
        ).toEqual(["https://a.example", "https://b.example", "https://c.example", "https://d.example"]);
    });

    it("names a link by its host without www, and ignores non-web links", () => {
        expect(linkHost("https://WWW.Shop.example/p/1?utm_source=fb")).toBe("shop.example");
        expect(linkHost("http://shop.example")).toBe("shop.example");
        expect(linkHost("whatsapp://send?phone=964")).toBeNull();
        expect(linkHost("not a link")).toBeNull();
    });

    it("knows a shop's subdomain and its verified domains", () => {
        expect(storeHosts("Kut", "usefermi.com:3001", ["www.kut-perfume.com", "Shop.IQ"])).toEqual(new Set(["kut.usefermi.com", "kut-perfume.com", "shop.iq"]));
        expect(storeHosts("kut", null, [])).toEqual(new Set());
    });

    it("matches only a host of the shop's own store, never a look-alike", () => {
        const hosts = new Set(["kut.usefermi.com", "kut-perfume.com"]);
        expect(adsPointToStore(["https://www.kut-perfume.com/p/9"], hosts)).toBe(true);
        expect(adsPointToStore(["https://kut.usefermi.com"], hosts)).toBe(true);
        expect(adsPointToStore(["https://other.usefermi.com", "https://kut-perfume.com.evil.example"], hosts)).toBe(false);
        expect(adsPointToStore([], hosts)).toBe(false);
    });
});

/** Meta answers by path: shared accounts, the system user, the read grant, and each account's ads. */
function stubMeta(adsByAccount: Record<string, unknown>, refuse: ReadonlySet<string> = new Set()) {
    const calls: { url: string; method: string; body: string | null }[] = [];
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: string, init: RequestInit) => {
            const url = new URL(input);
            calls.push({ url: input, method: init.method ?? "GET", body: init.body ? String(init.body) : null });
            const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => body });
            if (url.pathname.endsWith(`/${PARTNER.businessId}/client_ad_accounts`)) {
                return reply({
                    data: Object.keys(adsByAccount).map((id) => ({ account_id: id, name: `Account ${id}`, currency: "USD", account_status: 1 })),
                });
            }
            if (url.pathname.endsWith("/me")) return reply({ id: "777" });
            const account = url.pathname.match(/act_(\d+)\//)?.[1] ?? "";
            if (refuse.has(account)) return reply({ error: { message: `No access to ${account}` } }, false);
            if (url.pathname.endsWith("/assigned_users")) return reply({ success: true });
            return reply(adsByAccount[account]);
        }),
    );
    return calls;
}

const adsTo = (...links: string[]) => ({ data: links.map((link) => ({ creative: { object_story_spec: { link_data: { link } } } })) });

describe("sharedAccountsForShop", () => {
    beforeEach(() => {
        respond((q) => {
            if (q.target === "tenants") return { data: { slug: "kut" }, error: null };
            if (q.target === "tenant_domains") return { data: [{ domain: "kut-perfume.com" }], error: null };
            if (q.target === "meta_ads_connections") return { data: [{ ad_account_id: "333" }], error: null };
            return { data: null, error: null };
        });
    });

    it("offers only unclaimed shared accounts whose ads go to this shop's store", async () => {
        const calls = stubMeta({
            "111": adsTo("https://kut-perfume.com/p/1"),
            "222": adsTo("https://another-shop.example"),
            "333": adsTo("https://kut-perfume.com"),
        });
        const accounts = await sharedAccountsForShop(recordingSupabase as never, "tenant-kut", PARTNER);
        expect(accounts.map((a) => a.id)).toEqual(["111"]);
        // Claimed by another shop: never touched.
        expect(calls.some((c) => c.url.includes("act_333"))).toBe(false);
        const grant = calls.find((c) => c.url.includes("act_111/assigned_users"));
        expect(grant?.method).toBe("POST");
        expect(Object.fromEntries(new URLSearchParams(grant?.body ?? ""))).toEqual({ user: "777", tasks: '["ANALYZE"]', business: PARTNER.businessId });
        expect(calls.every((c) => !c.url.includes(PARTNER.accessToken))).toBe(true);
    });

    it("leaves out an account Meta refuses, and throws Meta's reason when it refuses them all", async () => {
        stubMeta({ "111": adsTo("https://kut.usefermi.com"), "222": adsTo("https://kut.usefermi.com") }, new Set(["222"]));
        expect((await sharedAccountsForShop(recordingSupabase as never, "tenant-kut", PARTNER)).map((a) => a.id)).toEqual(["111"]);

        stubMeta({ "111": adsTo("https://kut.usefermi.com") }, new Set(["111"]));
        await expect(sharedAccountsForShop(recordingSupabase as never, "tenant-kut", PARTNER)).rejects.toThrow(new MetaAdsError("No access to 111"));
    });
});
