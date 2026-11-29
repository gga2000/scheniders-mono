import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAdAccounts, fetchAdInsights, fetchCampaignInsights, fetchTokenHealth, MetaAdsError } from "./meta-ads";

const params = { adAccountId: "936978227928994", accessToken: "t".repeat(30), since: "2026-10-25", until: "2026-11-01" };

function mockFetch(body: unknown, ok = true) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok, status: ok ? 200 : 400, json: async () => body }));
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchCampaignInsights", () => {
    it("maps rows and takes the largest purchase action, never the sum", async () => {
        mockFetch({
            data: [{
                date_start: "2026-10-31", campaign_id: "1", campaign_name: "Perfume", spend: "12.34",
                impressions: "1000", clicks: "50",
                actions: [{ action_type: "omni_purchase", value: "4" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "4" }, { action_type: "link_click", value: "50" }],
            }],
        });
        const rows = await fetchCampaignInsights(params);
        expect(rows).toEqual([{ spendDate: "2026-10-31", campaignId: "1", campaignName: "Perfume", spendUsd: 12.34, impressions: 1000, clicks: 50, results: 4 }]);
    });

    it("sends the token in a header, not the URL", async () => {
        mockFetch({ data: [] });
        await fetchCampaignInsights(params);
        const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
        expect(String(url)).not.toContain(params.accessToken);
        expect((init as RequestInit).headers).toEqual({ Authorization: `Bearer ${params.accessToken}` });
    });

    it("surfaces Meta's error message", async () => {
        mockFetch({ error: { message: "Invalid OAuth access token", code: 190 } }, false);
        await expect(fetchCampaignInsights(params)).rejects.toThrow(new MetaAdsError("Invalid OAuth access token"));
    });

    it("rejects off-host paging links", async () => {
        mockFetch({ data: [], paging: { next: "https://evil.example/steal" } });
        await expect(fetchCampaignInsights(params)).rejects.toThrow("off-host");
    });
});

describe("fetchTokenHealth", () => {
    it("reads validity, expiry and ads_read scope", async () => {
        mockFetch({ data: { is_valid: true, expires_at: 1793577600, scopes: ["ads_read", "public_profile"] } });
        await expect(fetchTokenHealth("tok-12345678901234567890")).resolves.toEqual({
            isValid: true, expiresAt: "2026-11-02T00:00:00.000Z", hasAdsRead: true,
        });
    });

    it("treats expires_at 0 as never expiring and flags a missing ads_read scope", async () => {
        mockFetch({ data: { is_valid: true, expires_at: 0, scopes: ["public_profile"] } });
        await expect(fetchTokenHealth("tok-12345678901234567890")).resolves.toEqual({ isValid: true, expiresAt: null, hasAdsRead: false });
    });

    it("surfaces Meta errors", async () => {
        mockFetch({ error: { message: "Invalid OAuth access token", code: 190 } }, false);
        await expect(fetchTokenHealth("tok-12345678901234567890")).rejects.toThrow("Invalid OAuth access token");
    });
});

describe("fetchAdInsights", () => {
    it("maps ad rows with ad set, campaign and frequency", async () => {
        mockFetch({
            data: [{
                date_start: "2026-10-31", campaign_id: "1", campaign_name: "Perfume", adset_id: "5", adset_name: "Baghdad",
                ad_id: "9", ad_name: "Reel A", spend: "3.00", impressions: "2000", clicks: "40", frequency: "1.8",
                actions: [{ action_type: "omni_purchase", value: "2" }],
            }],
        });
        const rows = await fetchAdInsights(params);
        expect(rows).toEqual([{
            spendDate: "2026-10-31", campaignId: "1", campaignName: "Perfume", spendUsd: 3, impressions: 2000, clicks: 40, results: 2,
            adId: "9", adName: "Reel A", adsetId: "5", adsetName: "Baghdad", frequency: 1.8,
        }]);
    });

    it("rejects rows without an ad id", async () => {
        mockFetch({ data: [{ date_start: "2026-10-31", campaign_id: "1", campaign_name: "P", spend: "1" }] });
        await expect(fetchAdInsights(params)).rejects.toThrow("Unexpected response");
    });
});

describe("fetchAdAccounts", () => {
    it("lists the accounts a token can read, token in a header", async () => {
        mockFetch({
            data: [
                { account_id: "936978227928994", name: "Shop ads", currency: "USD", account_status: 1, business: { name: "Shop" } },
                { account_id: "111", name: "Old", currency: "EUR", account_status: 101 },
            ],
        });
        const accounts = await fetchAdAccounts(params.accessToken);
        expect(accounts).toEqual([
            { id: "936978227928994", name: "Shop ads", currency: "USD", status: 1, businessName: "Shop" },
            { id: "111", name: "Old", currency: "EUR", status: 101, businessName: null },
        ]);
        const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
        expect(String(url)).toContain("/me/adaccounts");
        expect(String(url)).not.toContain(params.accessToken);
        expect((init as RequestInit).headers).toEqual({ Authorization: `Bearer ${params.accessToken}` });
    });

    it("surfaces Meta's refusal and rejects off-host paging", async () => {
        mockFetch({ error: { message: "Invalid OAuth access token", code: 190 } }, false);
        await expect(fetchAdAccounts(params.accessToken)).rejects.toThrow(new MetaAdsError("Invalid OAuth access token"));
        mockFetch({ data: [], paging: { next: "https://evil.example/steal" } });
        await expect(fetchAdAccounts(params.accessToken)).rejects.toThrow("off-host");
    });
});
