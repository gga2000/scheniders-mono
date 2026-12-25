// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The pages over a fake database: what they write, and what a half-made code
// leaves behind when the database refuses it.
const h = vi.hoisted(() => ({
    writes: [] as Array<{ table: string; op: string; body?: unknown }>,
    refuseCodes: false,
    permissions: ["products.edit", "system.financials.view", "system.financials.edit"],
    tables: {} as Record<string, unknown[]>,
    counts: {} as Record<string, number>,
}));

vi.mock("@/lib/supabase", () => {
    const query = (table: string) => {
        let op = "select";
        const result = () => {
            if ((op === "insert" || op === "update") && table === "offer_codes" && h.refuseCodes) return { data: null, error: { code: "23505", message: "duplicate" } };
            return { data: op === "insert" ? { id: `new-${table}` } : (h.tables[table] ?? []), error: null, count: h.counts[table] ?? 0 };
        };
        const q: Record<string, unknown> = {
            then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad),
            maybeSingle: () => Promise.resolve({ data: (h.tables[table] ?? [])[0] ?? null, error: null }),
        };
        for (const chain of ["select", "eq", "order", "range", "single", "gte", "in", "match"]) q[chain] = () => q;
        for (const write of ["insert", "update", "delete"]) {
            q[write] = (body?: unknown) => {
                op = write;
                h.writes.push({ table, op, body });
                return q;
            };
        }
        return q;
    };
    return { supabase: { from: query, rpc: (name: string) => query(name) } };
});
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "t1", role: "staff", permissions: h.permissions, isLoading: false }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

import { OfferCodesPage } from "./offer-codes-page";
import { OfferPartnersPage } from "../partners/offer-partners-page";

const code = { id: "c1", code: "SARA10", kind: "code", label: null, offer_id: null, partner_id: "p1", batch_id: null, landing_product_id: null, is_active: true, ends_at: null, max_uses: null, once_per_phone: true, created_at: "2026-12-01T00:00:00Z" };
const spare = { ...code, id: "c2", code: "EID15", partner_id: null, offer_id: "o15" };
/** «15% with a code»: what the codes page makes for a simple discount. */
const offer15 = {
    ...{ id: "o15", name: "ob.reward.percent", scope_kind: "store", group_id: null, product_ids: [], min_subtotal_iqd: null, min_pieces: null, governorates: null, reward_kind: "percent", reward_value: 15 },
    ...{ is_active: true, combines: true, starts_at: null, ends_at: null, loss_confirmed_at: null, access: "key", max_orders: null, once_per_phone: false, show_left: false, created_at: "2026-12-01T00:00:00Z" },
};
const sara = { id: "p1", name: "سارة", platform: "instagram", handle: null, phone: null, commission_kind: "fixed", commission_value: 2000, is_active: true, created_at: "2026-12-01T00:00:00Z" };
const wrote = () => h.writes.map((w) => `${w.op} ${w.table}`);
const show = (page: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{page}</QueryClientProvider>);

beforeEach(() => {
    h.writes.length = 0;
    h.refuseCodes = false;
    h.permissions = ["products.edit", "system.financials.view", "system.financials.edit"];
    h.tables = { offer_codes: [code] };
    h.counts = {};
});
afterEach(cleanup);

async function openCode(name: string) {
    fireEvent.click(within(await screen.findByTestId(`offer-code-row-${name}`)).getByTestId("offer-code-edit"));
    await screen.findByTestId("offer-edit-code");
}
async function writeCode(text: string) {
    fireEvent.click(await screen.findByTestId("offer-code-new"));
    fireEvent.change(await screen.findByTestId("offer-code-input"), { target: { value: text } });
}

describe("codes page", () => {
    it("makes the offer that waits for a code, then the code that opens it", async () => {
        show(<OfferCodesPage />);
        await screen.findByTestId("offer-codes-table");
        await writeCode("eid 10");
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await screen.findByTestId("offer-code-made");
        expect(h.writes[0]).toMatchObject({ table: "offers", op: "insert", body: { access: "key", reward_kind: "percent", reward_value: 10, name: "ob.reward.percent", tenant_id: "t1" } });
        expect(h.writes[1]).toMatchObject({ table: "offer_codes", op: "insert", body: [{ code: "EID-10", offer_id: "new-offers", partner_id: null, once_per_phone: true }] });
    });

    it("takes the offer back when the code is refused", async () => {
        h.refuseCodes = true;
        show(<OfferCodesPage />);
        await screen.findByTestId("offer-codes-table");
        await writeCode("eid10");
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await waitFor(() => expect(h.writes.map((w) => `${w.op} ${w.table}`)).toEqual(["insert offers", "insert offer_codes", "delete offers"]));
        expect(screen.queryByTestId("offer-code-made")).toBeNull();
    });

    it("opens the discount the shop already has instead of making it twice", async () => {
        h.tables = { offer_codes: [code], offers: [offer15] };
        show(<OfferCodesPage />);
        await screen.findByTestId("offer-codes-table");
        await writeCode("noor15");
        fireEvent.change(screen.getByTestId("offer-give-value"), { target: { value: "15" } });
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await screen.findByTestId("offer-code-made");
        expect(h.writes).toMatchObject([{ table: "offer_codes", op: "insert", body: [{ code: "NOOR15", offer_id: "o15" }] }]);
    });

    it("changes a code's limits and leaves what it gives alone", async () => {
        h.tables = { offer_codes: [code, spare], offers: [offer15] };
        show(<OfferCodesPage />);
        await openCode("EID15");
        fireEvent.change(screen.getByTestId("offer-code-max"), { target: { value: "50" } });
        fireEvent.change(screen.getByTestId("offer-code-ends"), { target: { value: "2027-01-31" } });
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await waitFor(() => expect(screen.queryByTestId("offer-edit-code")).toBeNull());
        expect(h.writes).toEqual([{ table: "offer_codes", op: "update", body: { label: null, landing_product_id: null, ends_at: "2027-01-31T21:00:00.000Z", max_uses: 50, once_per_phone: true } }]);
    });

    it("gives a code another discount, and takes the new offer back when the code is refused", async () => {
        h.tables = { offer_codes: [code, spare], offers: [offer15] };
        h.refuseCodes = true;
        show(<OfferCodesPage />);
        await openCode("EID15");
        fireEvent.change(screen.getByTestId("offer-give-value"), { target: { value: "20" } });
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await waitFor(() => expect(wrote()).toEqual(["insert offers", "update offer_codes", "delete offers"]));
        h.refuseCodes = false;
        h.writes.length = 0;
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await waitFor(() => expect(screen.queryByTestId("offer-edit-code")).toBeNull());
        expect(wrote()).toEqual(["insert offers", "update offer_codes"]);
        expect(h.writes[1].body).toMatchObject({ offer_id: "new-offers" });
    });

    it("asks before a code goes, and takes the discount nothing else opens with it", async () => {
        h.tables = { offer_codes: [code, spare], offers: [offer15] };
        show(<OfferCodesPage />);
        await openCode("EID15");
        fireEvent.click(screen.getByTestId("offer-code-delete"));
        await screen.findByTestId("offer-delete-dialog");
        expect(h.writes).toEqual([]);
        fireEvent.click(screen.getByTestId("offer-delete-confirm"));
        await waitFor(() => expect(wrote()).toEqual(["delete offer_codes", "delete offers"]));
    });

    it("keeps the discount when the merchant says so, or when orders used it", async () => {
        h.tables = { offer_codes: [code, spare], offers: [offer15] };
        h.counts = { order_offers: 3 };
        show(<OfferCodesPage />);
        await openCode("EID15");
        fireEvent.click(screen.getByTestId("offer-code-delete"));
        fireEvent.click(await screen.findByTestId("offer-delete-confirm"));
        await waitFor(() => expect(screen.queryByTestId("offer-delete-dialog")).toBeNull());
        await openCode("EID15");
        fireEvent.click(screen.getByTestId("offer-code-delete"));
        fireEvent.click(await screen.findByTestId("offer-delete-offer"));
        fireEvent.click(screen.getByTestId("offer-delete-confirm"));
        await waitFor(() => expect(wrote()).toEqual(["delete offer_codes", "delete offer_codes"]));
    });

    it("never offers to delete a code with orders", async () => {
        h.tables = { offer_codes: [spare], offers: [offer15], offer_code_stats: [{ code_id: "c2", visits: 0, used: 1, orders: 1, delivered: 0, open: 1, returned: 0, cancelled: 0, sales: 0, saved: 0 }] };
        show(<OfferCodesPage />);
        await openCode("EID15");
        expect(screen.queryByTestId("offer-code-delete")).toBeNull();
    });

    it("never offers a code the shop already has", async () => {
        show(<OfferCodesPage />);
        await screen.findByTestId("offer-codes-table");
        await writeCode("sara10");
        expect(screen.getByTestId<HTMLButtonElement>("offer-code-save").disabled).toBe(true);
    });

    it("shows a member without the permission no way to change anything", async () => {
        h.permissions = [];
        show(<OfferCodesPage />);
        await screen.findByTestId("offer-codes-table");
        for (const id of ["offer-code-new", "offer-code-edit", "offer-code-switch"]) expect(screen.queryByTestId(id)).toBeNull();
    });
});

describe("partners page", () => {
    it("stays shut for a member who may not see money", async () => {
        h.permissions = ["products.edit"];
        show(<OfferPartnersPage />);
        expect(await screen.findByTestId("offer-partners-locked")).toBeTruthy();
    });

    it("gives a creator a second code, on the discount the shop already has", async () => {
        h.tables = { offer_codes: [code], offer_partners: [sara], offers: [offer15] };
        show(<OfferPartnersPage />);
        fireEvent.click(await screen.findByTestId("offer-partner-new-code"));
        fireEvent.change(await screen.findByTestId("offer-code-input"), { target: { value: "sara15" } });
        fireEvent.change(screen.getByTestId("offer-give-value"), { target: { value: "15" } });
        fireEvent.click(screen.getByTestId("offer-code-save"));
        await screen.findByTestId("offer-code-made");
        expect(h.writes).toMatchObject([{ table: "offer_codes", op: "insert", body: [{ code: "SARA15", offer_id: "o15", partner_id: "p1" }] }]);
    });

    it("pauses all of a creator's codes at once", async () => {
        h.tables = { offer_codes: [code], offer_partners: [sara] };
        show(<OfferPartnersPage />);
        fireEvent.click(await screen.findByTestId("offer-partner-edit"));
        fireEvent.click(await screen.findByTestId("offer-partner-codes-on"));
        fireEvent.click(screen.getByTestId("offer-partner-save"));
        await waitFor(() => expect(wrote()).toEqual(["update offer_partners", "update offer_codes"]));
        expect(h.writes[1].body).toEqual({ is_active: false });
    });

    it("deletes a creator made by mistake, and leaves one who was ever paid", async () => {
        h.tables = { offer_codes: [code], offer_partners: [sara] };
        h.counts = { partner_payments: 1 };
        show(<OfferPartnersPage />);
        const remove = async () => {
            fireEvent.click(await screen.findByTestId("offer-partner-delete"));
            fireEvent.click(await screen.findByTestId("offer-delete-confirm"));
            await waitFor(() => expect(screen.queryByTestId("offer-delete-dialog")).toBeNull());
        };
        fireEvent.click(await screen.findByTestId("offer-partner-edit"));
        await remove();
        expect(h.writes).toEqual([]);
        h.counts = {};
        await remove();
        expect(wrote()).toEqual(["delete offer_codes", "delete offer_partners"]);
    });

    it("shows a long statement in parts", async () => {
        const order = { order_no: "4261", placed_at: "2026-12-01T00:00:00Z", delivered_at: "2026-12-04T00:00:00Z", code_id: "c1", outcome: "delivered", own_order: false, base: 20_000, commission: 2000 };
        h.tables = { offer_codes: [code], offer_partners: [sara], partner_statement_orders: Array.from({ length: 70 }, (_, i) => ({ ...order, order_id: `o${i}` })) };
        show(<OfferPartnersPage />);
        fireEvent.click(await screen.findByTestId("offer-partner-statement"));
        expect(await screen.findAllByTestId("offer-statement-order")).toHaveLength(50);
        fireEvent.click(screen.getByTestId("offer-statement-more"));
        expect(screen.getAllByTestId("offer-statement-order")).toHaveLength(70);
    });
});
