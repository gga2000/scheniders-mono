import { describe, expect, it } from "vitest";
import { DASHBOARD_HOSTS, dashboardRedirectUrl } from "./dashboard-host";

const page = (host: string | null, pathname = "/orders", search = "", method = "GET") => ({ host, method, pathname, search });

describe("dashboardRedirectUrl", () => {
    const hosts = { to: "app.usefermi.com", from: ["schenidersapp.xyz", "scheniders-platform.vercel.app"] };

    it("moves a page on an old address to the same path and query", () => {
        expect(dashboardRedirectUrl(hosts, page("schenidersapp.xyz", "/orders", "?status=new"))).toBe(
            "https://app.usefermi.com/orders?status=new",
        );
        expect(dashboardRedirectUrl(hosts, page("SchenidersApp.xyz:443", "/", ""))).toBe("https://app.usefermi.com/");
        expect(dashboardRedirectUrl(hosts, page("scheniders-platform.vercel.app", "/login", "?returnTo=%2Forders", "HEAD"))).toBe(
            "https://app.usefermi.com/login?returnTo=%2Forders",
        );
    });

    it("serves the new address, other hosts and form posts where they are", () => {
        expect(dashboardRedirectUrl(hosts, page("app.usefermi.com"))).toBeNull();
        expect(dashboardRedirectUrl(hosts, page("scheniders-platform-abc123-goodguyali.vercel.app"))).toBeNull();
        expect(dashboardRedirectUrl(hosts, page("localhost:3000"))).toBeNull();
        expect(dashboardRedirectUrl(hosts, page("schenidersapp.xyz", "/login", "", "POST"))).toBeNull();
        expect(dashboardRedirectUrl(hosts, page(null))).toBeNull();
    });

    it("never moves the new address onto itself", () => {
        expect(dashboardRedirectUrl({ to: "app.usefermi.com", from: ["app.usefermi.com"] }, page("app.usefermi.com"))).toBeNull();
    });
});

describe("DASHBOARD_HOSTS", () => {
    it("sends both old addresses to app.usefermi.com", () => {
        expect(dashboardRedirectUrl(DASHBOARD_HOSTS, page("scheniders-platform.vercel.app", "/orders"))).toBe(
            "https://app.usefermi.com/orders",
        );
        expect(dashboardRedirectUrl(DASHBOARD_HOSTS, page("schenidersapp.xyz", "/orders/123", "?tab=items"))).toBe(
            "https://app.usefermi.com/orders/123?tab=items",
        );
    });

    it("serves app.usefermi.com itself", () => {
        expect(dashboardRedirectUrl(DASHBOARD_HOSTS, page("app.usefermi.com", "/orders"))).toBeNull();
    });
});
