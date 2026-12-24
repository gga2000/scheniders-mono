// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The pages over a fake database: what they write, and what a half-made code
// leaves behind when the database refuses it.
const h = vi.hoisted(() => ({
    writes: [] as Array<{ table: string; op: string; body?: unknown }>,
    refuseCodes: false,
    permissions: ["products.edit", "system.financials.view", "system.financials.edit"],
    tables: {} as Record<string, unknown[]>,
}));

vi.mock("@/lib/supabase", () => {
    const query = (table: string) => {
        let op = "select";
        const result = () => {
            if (op === "insert" && table === "offer_codes" && h.refuseCodes) return { data: null, error: { code: "23505", message: "duplicate" } };
            return { data: op === "insert" ? { id: `new-${table}` } : (h.tables[table] ?? []), error: null };
        };
        const q: Record<string, unknown> = {
            then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad),
            maybeSingle: () => Promise.resolve({ data: (h.tables[table] ?? [])[0] ?? null, error: null }),
        };
        for (const chain of ["select", "eq", "order", "range", "single", "gte", "in"]) q[chain] = () => q;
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
const show = (page: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{page}</QueryClientProvider>);

beforeEach(() => {
    h.writes.length = 0;
    h.refuseCodes = false;
    h.permissions = ["products.edit", "system.financials.view", "system.financials.edit"];
    h.tables = { offer_codes: [code] };
});
afterEach(cleanup);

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
        expect(h.writes[0]).toMatchObject({ table: "offers", op: "insert", body: { access: "key", reward_kind: "percent", reward_value: 10, tenant_id: "t1" } });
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
        expect(screen.queryByTestId("offer-code-new")).toBeNull();
        expect(screen.queryByTestId("offer-code-switch")).toBeNull();
    });
});

describe("partners page", () => {
    it("stays shut for a member who may not see money", async () => {
        h.permissions = ["products.edit"];
        show(<OfferPartnersPage />);
        expect(await screen.findByTestId("offer-partners-locked")).toBeTruthy();
    });
});
