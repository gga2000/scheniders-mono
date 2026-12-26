import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
const authedFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authed-fetch", () => ({ authedFetch }));
const loadLabelLogo = vi.hoisted(() => vi.fn());
vi.mock("@/lib/label-logo", () => ({ loadLabelLogo }));

import { appSettingsKey, tenantKey } from "@/lib/frame-reads";
import { primeConnectionRead } from "./use-prime-link";
import { labelBrandFromSettings, readLabelBrand } from "./use-label-brand";

const store = { name: "متجر شنايدرز", whatsappNumber: "07700000000" };
const linked = { primeLinked: true, shopLogo: "data:image/png;base64,AAAA", store };

describe("labelBrandFromSettings", () => {
    it("prints the shop's line and the packing slip, nothing else, for a shop that switched nothing on", () => {
        expect(labelBrandFromSettings({}, { primeLinked: false, shopLogo: null, store })).toEqual({
            primeLogo: false,
            shopLogo: null,
            shop: { name: "متجر شنايدرز", phone: "07700000000" },
            warnings: [],
            ownWarning: "",
            rule: null,
            customerNote: "",
            packingSlip: true,
        });
    });

    it("leaves the packing slip off when the shop turned it off", () => {
        expect(labelBrandFromSettings({ packing_slip: false }, linked).packingSlip).toBe(false);
    });

    it("leaves the shop's line off, or its number, when the shop says so", () => {
        expect(labelBrandFromSettings({ shop_line: false }, linked).shop).toBeNull();
        expect(labelBrandFromSettings({ shop_phone: false }, linked).shop).toEqual({ name: "متجر شنايدرز", phone: "" });
        expect(labelBrandFromSettings({ shop_phone_number: " 07811112222 " }, linked).shop?.phone).toBe("07811112222");
        expect(labelBrandFromSettings({}, { ...linked, store: null }).shop).toBeNull();
    });

    it("reads the old fragile switch as glass until warnings are picked", () => {
        expect(labelBrandFromSettings({ fragile_warning: true }, linked).warnings).toEqual(["glass"]);
        expect(labelBrandFromSettings({ fragile_warning: true, label_warnings: ["cool"] }, linked).warnings).toEqual(["cool"]);
    });

    it("keeps known warnings only, once each, at most three", () => {
        expect(labelBrandFromSettings({ label_warnings: ["glass", "nope", "glass", "cool", "up", "dry"] }, linked).warnings).toEqual(["glass", "cool", "up"]);
    });

    it("uses the rule's own words until the shop types its own", () => {
        expect(labelBrandFromSettings({ no_open_warning: true }, linked).rule).toEqual({ kind: "noopen", text: "يمنع فتح الطرد منعاً باتاً", subtext: "" });
        expect(labelBrandFromSettings({ no_open_warning: true, no_open_kind: "tryon" }, linked).rule).toEqual({
            kind: "tryon",
            text: "يُسمح بالقياس",
            subtext: "القياس قدام المندوب، وإذا ما ناسب يرجع وياه",
        });
        expect(labelBrandFromSettings({ no_open_warning: true, no_open_kind: "tryon", no_open_subtext: "" }, linked).rule?.subtext).toBe("");
        expect(
            labelBrandFromSettings({ no_open_warning: true, no_open_text: "  يمنع فتح العطر ", no_open_subtext: "الفحص بالعينة" }, linked).rule,
        ).toEqual({ kind: "noopen", text: "يمنع فتح العطر", subtext: "الفحص بالعينة" });
        expect(labelBrandFromSettings({ no_open_warning: false, no_open_text: "x" }, linked).rule).toBeNull();
        expect(labelBrandFromSettings({ no_open_warning: true, no_open_kind: "bogus" }, linked).rule?.kind).toBe("noopen");
    });

    it("cuts saved text to what Settings allows, so the label keeps its lines", () => {
        const brand = labelBrandFromSettings(
            { customer_note: "ب".repeat(200), no_open_warning: true, no_open_text: "ا".repeat(80), own_warning: "ت".repeat(40) },
            linked,
        );
        expect(brand.customerNote).toHaveLength(55);
        expect(brand.rule?.text).toHaveLength(40);
        expect(brand.ownWarning).toHaveLength(18);
    });

    it("prints the shop logo only when the shop switched it on", () => {
        expect(labelBrandFromSettings({ shop_logo: true }, linked).shopLogo).toBe(linked.shopLogo);
        expect(labelBrandFromSettings({ shop_logo: false }, linked).shopLogo).toBeNull();
    });
});

describe("readLabelBrand", () => {
    beforeEach(() => vi.clearAllMocks());

    /** The page's cache, as it stands when a label is asked for from an order's card. */
    function page(print: Record<string, unknown>, primeKnown = true) {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        queryClient.setQueryData(appSettingsKey("t1"), { print_settings: print });
        queryClient.setQueryData(tenantKey("t1"), { business_name: "متجر شنايدرز", whatsapp: "07700000000", branding_logo_url: "https://x.test/logo.png" });
        if (primeKnown) queryClient.setQueryData(primeConnectionRead("t1").queryKey, { connected: true });
        return queryClient;
    }

    it("gives the desk's own marks from what the page has read, asking for nothing", async () => {
        const brand = await readLabelBrand(page({ customer_note: "شكراً" }), "t1");
        expect(brand).toEqual(labelBrandFromSettings({ customer_note: "شكراً" }, { primeLinked: true, shopLogo: null, store }));
        expect(authedFetch).not.toHaveBeenCalled();
        expect(loadLabelLogo).not.toHaveBeenCalled();
    });

    it("fetches the logo for a shop that prints it, and goes on without one that cannot be read", async () => {
        const queryClient = page({ shop_logo: true });
        loadLabelLogo.mockResolvedValueOnce("data:image/png;base64,AAAA");
        expect((await readLabelBrand(queryClient, "t1")).shopLogo).toBe("data:image/png;base64,AAAA");

        const other = page({ shop_logo: true });
        other.setQueryDefaults(["label-logo"], { retry: false });
        loadLabelLogo.mockRejectedValue(new Error("404"));
        vi.useFakeTimers();
        const brand = readLabelBrand(other, "t1");
        await vi.runAllTimersAsync();
        vi.useRealTimers();
        expect((await brand).shopLogo).toBeNull();
    });

    it("leaves Prime's mark off when Prime does not answer", async () => {
        authedFetch.mockResolvedValue({ ok: false, status: 503 });
        expect((await readLabelBrand(page({}, false), "t1")).primeLogo).toBe(false);
    });
});
