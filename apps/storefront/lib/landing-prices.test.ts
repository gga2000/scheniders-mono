import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The landing page is a plain file with its prices typed by hand, so a price
 * migration does not reach it. This holds its typed prices to the ones the
 * migrations leave in plan_limits. A price changed on the admin app's Plans
 * page is in no migration: that page says to change the landing page too.
 */

const root = join(__dirname, "../../..");
const landing = readFileSync(join(root, "apps/storefront/public/landing/index.html"), "utf8");

type Prices = Partial<Record<"base_price_iqd" | "order_price_iqd" | "extra_member_price_iqd" | "pos_branch_price_iqd", number | null>>;

/** plan_limits' prices after every migration's `UPDATE ... WHERE plan = '...'`. */
function seededPrices(): Record<string, Prices> {
    const dir = join(root, "packages/supabase/migrations");
    const plans: Record<string, Prices> = {};
    for (const file of readdirSync(dir).filter((f) => /^\d{14}_.*\.sql$/.test(f)).sort()) {
        const sql = readFileSync(join(dir, file), "utf8");
        for (const [, set, plan] of sql.matchAll(/^UPDATE public\.plan_limits\s+SET ([^;]*?)\s+WHERE plan = '(\w+)';/gm)) {
            for (const [, column, value] of set.matchAll(/\b(base_price_iqd|order_price_iqd|extra_member_price_iqd|pos_branch_price_iqd) = (\d+|NULL)/g)) {
                plans[plan] = { ...plans[plan], [column]: value === "NULL" ? null : Number(value) };
            }
        }
    }
    return plans;
}

const seeded = seededPrices();
const typed = (n: number) => n.toLocaleString("en-US");
const PLANS = [
    { key: "starter", name: "Start", total: "totS" },
    { key: "growth", name: "Team", total: "totT" },
    { key: "professional", name: "Business", total: "totB" },
] as const;

describe("the terms page's typed prices", () => {
    const terms = readFileSync(join(root, "apps/platform/app/legal/terms/page.tsx"), "utf8");
    it.each([
        ["starter", "Start", "بداية"],
        ["growth", "Team", "فريق"],
        ["professional", "Business", "أعمال"],
    ])("%s: both languages say the seeded price", (key, en, ar) => {
        const { base_price_iqd: base, order_price_iqd: fee } = seeded[key] as { base_price_iqd: number; order_price_iqd: number };
        expect(terms).toContain(`${en}: ${typed(base)} IQD a month, and ${fee} IQD for each delivered order.`);
        expect(terms).toContain(`${ar}: ${typed(base)} د.ع بالشهر، و${fee} د.ع على كل طلب واصل.`);
    });
});

describe("the landing page's typed prices", () => {
    it.each(PLANS)("$name: the card, the calculator and the search data say the seeded price", ({ key, name, total }) => {
        const { base_price_iqd: base, order_price_iqd: fee } = seeded[key] as { base_price_iqd: number; order_price_iqd: number };
        const card = landing.split("<article").find((part) => part.includes(`<small>${name}</small>`)) ?? "";
        expect(card).toContain(`<b class="n">${typed(base)}</b><span>د.ع بالشهر</span>`);
        expect(card).toContain(`+ <b class="n">${fee}</b> د.ع على الطلب الواصل`);
        expect(landing).toContain(`$('#${total}').textContent=fmt(${base}+${fee}*n)`);
        expect(landing).toContain(`{"@type":"Offer","name":"${name}","price":"${base}","priceCurrency":"IQD"}`);
    });

    it("the add-ons line says the seeded add-on prices", () => {
        const { extra_member_price_iqd: member, pos_branch_price_iqd: branch } = seeded.professional as Record<string, number>;
        // Only Business sells an extra person; Team and Business sell a till branch.
        expect([seeded.growth?.extra_member_price_iqd, seeded.growth?.pos_branch_price_iqd]).toEqual([null, branch]);
        expect(landing).toContain(`شخص زيادة <span class="n">${typed(member)}</span> بالشهر بباقة أعمال. فرع كاشير <span class="n">${typed(branch)}</span> بالشهر بباقة فريق وأعمال.`);
    });
});
