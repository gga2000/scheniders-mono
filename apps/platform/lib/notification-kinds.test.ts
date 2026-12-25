import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ATTENTION_TYPES, countsOnBell, notificationKind } from "./notification-kinds";

const MIGRATIONS = join(__dirname, "..", "..", "..", "packages", "supabase", "migrations");

/** The newest SQL body of public.notification_kind. */
function latestKindSql(): string {
    let latest: string | null = null;
    for (const file of readdirSync(MIGRATIONS).filter((f) => /^\d{14}_.*\.sql$/.test(f)).sort()) {
        const sql = readFileSync(join(MIGRATIONS, file), "utf8");
        const at = sql.search(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.notification_kind\s*\(/i);
        if (at < 0) continue;
        const open = sql.indexOf("$$", at);
        latest = sql.slice(open + 2, sql.indexOf("$$", open + 2));
    }
    if (!latest) throw new Error("no migration defines public.notification_kind");
    return latest;
}

describe("notification kinds", () => {
    it("lists the same lines that need someone as the database", () => {
        const sql = latestKindSql();
        const list = sql.slice(sql.indexOf("p_type IN ("), sql.indexOf(") THEN 'attention'"));
        const types = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
        expect(new Set(types)).toEqual(new Set(ATTENTION_TYPES));
    });

    it("sorts every line the shops have written into one kind", () => {
        expect(notificationKind("order.created", "orders")).toBe("new_orders");
        // An unfinished checkout never counts as a new order (R3-L5).
        expect(notificationKind("order.lead", "orders")).toBe("other");
        expect(notificationKind("customer.cart_recovered", "customer")).toBe("new_orders");
        expect(notificationKind("order.status_changed", "orders")).toBe("changes");
        expect(notificationKind("order.bulk_status_changed", "orders")).toBe("changes");
        expect(notificationKind("order.sla_breached", "orders")).toBe("attention");
        expect(notificationKind("prime.cancelled", "delivery")).toBe("attention");
        expect(notificationKind("prime.delivered", "delivery")).toBe("delivery");
        expect(notificationKind("prime.payment", "delivery")).toBe("delivery");
        expect(notificationKind("chat.mention", "chat")).toBe("team");
        expect(notificationKind("support.reply", "support")).toBe("team");
        expect(notificationKind("team.member_joined", "team")).toBe("team");
        expect(notificationKind("wallet.topup_approved", "finance")).toBe("money");
        expect(notificationKind("billing.renewal_soon", "finance")).toBe("money");
        expect(notificationKind("finance.wallet_empty", "finance")).toBe("attention");
        expect(notificationKind("customer.review_created", "customer")).toBe("other");
    });

    it("counts on the bell what needs someone, new orders and team lines, never your own", () => {
        const line = (kind: Parameters<typeof countsOnBell>[0]["kind"], actor: string | null = null, read = false) =>
            ({ kind, actor_name: actor, is_read: read });
        expect(countsOnBell(line("new_orders"), "Ali")).toBe(true);
        expect(countsOnBell(line("attention"), "Ali")).toBe(true);
        expect(countsOnBell(line("team", "noor"), "Ali")).toBe(true);
        expect(countsOnBell(line("changes"), "Ali")).toBe(false);
        expect(countsOnBell(line("delivery"), "Ali")).toBe(false);
        expect(countsOnBell(line("new_orders", "Ali"), "Ali")).toBe(false);
        expect(countsOnBell(line("new_orders", null, true), "Ali")).toBe(false);
        expect(countsOnBell(line("new_orders", "Ali"), null)).toBe(true);
    });
});
