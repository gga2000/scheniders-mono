import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The post-purchase deal sets a price that lands on real orders (the storefront
 * upsell route). Migrations apply in version order, so the newest file matching
 * a statement is the live one.
 */
const dir = path.resolve(__dirname, "../../../packages/supabase/migrations");

function newest(signature: RegExp): string {
    const files = fs
        .readdirSync(dir)
        .filter((f) => /^\d{14}_.+\.sql$/.test(f))
        .sort()
        .filter((f) => signature.test(fs.readFileSync(path.join(dir, f), "utf8")));
    expect(files.length).toBeGreaterThan(0);
    return fs.readFileSync(path.join(dir, files[files.length - 1]), "utf8").replace(/^\s*--.*$/gm, "");
}

function policy(body: string, name: string): string {
    const start = body.indexOf(`CREATE POLICY "${name}"`);
    expect(start).toBeGreaterThanOrEqual(0);
    return body.slice(start, body.indexOf(";", start));
}

describe("post_purchase_offers write guard", () => {
    const body = newest(/CREATE POLICY "\w+" ON public\.post_purchase_offers/);

    it("drops the membership-only policy that let any member set a deal price", () => {
        expect(body).toMatch(/DROP POLICY IF EXISTS "tenant_isolation_all" ON public\.post_purchase_offers/);
        expect(body).not.toMatch(/CREATE POLICY "tenant_isolation_all" ON public\.post_purchase_offers/);
    });

    it("lets members read, and only products.edit write", () => {
        expect(policy(body, "tenant_isolation_select")).toMatch(/FOR SELECT TO authenticated\s+USING \(tenant_id IN \(SELECT public\.get_user_tenant_ids\(\)\)\)/);
        for (const name of ["post_purchase_offers_insert", "post_purchase_offers_update", "post_purchase_offers_delete"]) {
            expect(policy(body, name)).toMatch(/public\.has_tenant_permission\(tenant_id, 'products\.edit'\)/);
            expect(policy(body, name)).not.toMatch(/get_user_tenant_ids/);
        }
    });
});

describe("post_purchase_append_line", () => {
    const body = newest(/CREATE OR REPLACE FUNCTION public\.post_purchase_append_line\(/i);

    it("is callable by the service role only", () => {
        expect(body).toMatch(/REVOKE ALL ON FUNCTION public\.post_purchase_append_line\([^)]*\) FROM PUBLIC, anon, authenticated/i);
        expect(body).toMatch(/GRANT EXECUTE ON FUNCTION public\.post_purchase_append_line\([^)]*\) TO service_role/i);
    });

    it("appends only on the version read, to a new order that is not deleted, in its tenant", () => {
        expect(body).toMatch(/WHERE[\s\S]*id = _order_id[\s\S]*tenant_id = _tenant_id[\s\S]*version = _version[\s\S]*status = 'new'[\s\S]*deleted_at IS NULL/i);
    });
});
