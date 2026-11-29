import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The Gifts template promises a surprise: the shop confirms with the sender,
 * and nothing reaches the receiver before the delivery. The order's own phone
 * is the sender's, so every WhatsApp and SMS already goes to the sender. This
 * guard keeps it that way: the receiver's number (`recipient_phone`, or
 * `deliveryContact`, which returns it) may be read only by the courier
 * hand-off, the label, the order screens that show it, and the checkout that
 * saves it. A messaging module that starts reading it fails here.
 */
const ALLOWED = new Set([
    "types/order.ts",
    "lib/repositories/order-columns.ts",
    "lib/shipping/courier-sheets.ts",
    "lib/shipping/export-columns.ts",
    "lib/prime/shipment-payload.ts",
    "lib/waseet-api.ts",
    "lib/dispatch-label.ts",
    "lib/orders/gift-card-print.ts",
    "components/orders/order-gift-block.tsx",
]);

const READS_RECEIVER = /\brecipient_phone\b|\bdeliveryContact\b/;

describe("gift surprise", () => {
    it("only the courier hand-off, the label and the order screens read the receiver's number", () => {
        const root = path.resolve(__dirname, "..");
        const readers: string[] = [];
        const walk = (dir: string) => {
            for (const name of readdirSync(dir)) {
                if (name === "node_modules" || name.startsWith(".") || name === "e2e") continue;
                const full = path.join(dir, name);
                if (statSync(full).isDirectory()) {
                    walk(full);
                    continue;
                }
                if (!/\.(ts|tsx)$/.test(name) || /\.test\.(ts|tsx)$/.test(name)) continue;
                if (READS_RECEIVER.test(readFileSync(full, "utf8"))) readers.push(path.relative(root, full).split(path.sep).join("/"));
            }
        };
        for (const dir of ["app", "components", "hooks", "lib"]) walk(path.join(root, dir));
        expect(readers.filter((r) => !ALLOWED.has(r))).toEqual([]);
    });
});
