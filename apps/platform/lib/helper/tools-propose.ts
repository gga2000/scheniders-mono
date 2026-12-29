import { z } from "zod";
import { EXPENSE_CATEGORIES } from "@/types/expense";
import { McpToolError } from "@/lib/mcp/tool";
import { baghdadToday, iqd } from "@/lib/mcp/format";
import { findProduct, pickVariant, productRefSchema, variantRefSchema } from "@/lib/mcp/products";
import type { McpCaller } from "@/lib/mcp/caller";
import type { HelperChange } from "@/lib/helper/protocol";
import { issueProposal } from "@/lib/helper/proposal";
import { defineHelperTool, type HelperContext } from "@/lib/helper/tool";

/** These tools change nothing: each draws a card, and only the person's tap on it runs the change (lib/helper/run-change.ts). */

function offer({ caller, card }: HelperContext, change: HelperChange, says: string): string {
    card({ kind: "change", change, ...issueProposal(caller, change) });
    return `Card shown, nothing changed yet: ${says}. It waits for the person's tap.`;
}

/** The line a change is for. A product sold by weight counts in steps, which one short sentence gets wrong: the app's own page does it. */
async function findLine(caller: McpCaller, productRef: string) {
    const { product, variants } = await findProduct(caller, productRef);
    const { data, error } = await caller.db.from("products").select("sell_unit").eq("tenant_id", caller.tenantId).eq("id", product.id).single();
    if (error) throw error;
    if (data.sell_unit) throw new McpToolError(`${product.name} is sold by ${data.sell_unit}; its stock and price are changed on its own page in Products.`);
    return { product, variants };
}

export const proposeStock = defineHelperTool({
    name: "propose_stock",
    doing: "write",
    description:
        "Show a card that sets a product's pieces on the shelf to a counted number (`mode: set`) or adds or removes some (`mode: add`, negative to remove). " +
        "Give the exact product name or id from `stock`, and the size when it has sizes.",
    input: z.object({
        product: productRefSchema,
        variant: variantRefSchema.optional(),
        mode: z.enum(["set", "add"]),
        amount: z.number().int().min(-100_000).max(1_000_000),
        reason: z.enum(["received", "damaged", "other"]).default("other").describe("Only for `add`: why"),
    }),
    async run(ctx, input) {
        const { product, variants } = await findLine(ctx.caller, input.product);
        const variant = pickVariant(product, variants, input.variant);
        const from = (variant ?? product).stock_quantity ?? 0;
        const held = Math.max(0, (variant ?? product).reserved_quantity ?? 0);
        const to = input.mode === "set" ? input.amount : from + input.amount;
        const name = variant ? `${product.name} - ${variant.name}` : product.name;
        if (to < 0) throw new McpToolError(`${name} has ${from} in stock, so ${-input.amount} cannot be taken off.`);
        if (to === from) return `${name} already has ${from}. No card needed.`;
        return offer(
            ctx,
            { kind: "stock", productId: product.id, variantId: variant?.id ?? null, name, from, to, held, reason: input.mode === "set" ? "count" : input.reason },
            `${name} pieces on the shelf ${from} to ${to}${held > 0 ? `; confirmed orders hold ${held} of them, so ${to - held} will be left to sell` : ""}`,
        );
    },
});

export const proposePrice = defineHelperTool({
    name: "propose_price",
    doing: "write",
    description:
        "Show a card that changes a product's price, or one size's price. Whole Iraqi dinars. " +
        "Give the exact product name or id from `stock`; without a size it changes the product's price, which every size without its own price follows. A price under 1,000 usually means thousands: ask first.",
    input: z.object({
        product: productRefSchema,
        variant: variantRefSchema.optional(),
        price: z.number().int().min(1).max(100_000_000),
    }),
    async run(ctx, input) {
        const { product, variants } = await findLine(ctx.caller, input.product);
        const variant = input.variant === undefined ? null : pickVariant(product, variants, input.variant);
        const from = variant ? (variant.price ?? product.price) : product.price;
        const was = (variant ?? product).compare_at_price;
        const name = variant ? `${product.name} - ${variant.name}` : product.name;
        if (from === input.price) return `${name} is already ${iqd(from)}. No card needed.`;
        if (was !== null && was <= input.price) {
            throw new McpToolError(`${name} shows an old price of ${iqd(was)} crossed out; the new price must stay under it, or the old price is changed first on the product's page.`);
        }
        const sizes = variant ? [] : variants.filter((v) => v.is_enabled !== false);
        const own = sizes.filter((v) => v.price !== null);
        if (sizes.length > 0 && own.length === sizes.length) {
            throw new McpToolError(
                `Every size of ${name} has its own price, so the product's price changes nothing. Ask which size: ${own.map((v) => `${v.name} ${iqd(v.price)}`).join(", ")}.`,
            );
        }
        // What the website charges: a size's own price, else the product's website price, else its price.
        const shopFrom = (variant ? variant.price : null) ?? product.website_price ?? product.price;
        const shopTo = variant ? input.price : (product.website_price ?? input.price);
        const website = shopFrom !== null && (shopFrom !== from || shopTo !== input.price) ? { from: shopFrom, to: shopTo } : null;
        return offer(
            ctx,
            {
                kind: "price",
                productId: product.id,
                variantId: variant?.id ?? null,
                name,
                from,
                to: input.price,
                website,
                ownSizes: own.length,
                followedProduct: variant !== null && variant.price === null,
            },
            `${name} price ${from === null ? "none" : iqd(from)} to ${iqd(input.price)}` +
                (website === null ? "" : website.from === website.to ? `. The website has its own price for it, ${iqd(website.from)}, which stays; say so` : `. The website charges ${iqd(website.from)} now and will charge ${iqd(website.to)}; say so`) +
                (own.length > 0 ? `. These sizes keep their own price; say so: ${own.map((v) => v.name).join(", ")}` : ""),
        );
    },
});

export const proposeExpense = defineHelperTool({
    name: "propose_expense",
    doing: "write",
    description:
        "Show a card that records an expense for a day (default today). Courier bills are `shipping`, ads are `marketing`, boxes and bags are `packaging`; use `other` when none fits.",
    input: z.object({
        category: z.enum(EXPENSE_CATEGORIES),
        amount: z.number().int().min(1).max(1_000_000_000),
        description: z.string().trim().min(1).max(200),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }),
    async run(ctx, input) {
        const date = input.date ?? baghdadToday();
        if (date > baghdadToday()) throw new McpToolError("An expense cannot be dated in the future.");
        return offer(
            ctx,
            // A number the person typed is saved as they typed it; the model only ever sees its mark.
            { kind: "expense", date, category: input.category, amount: input.amount, description: ctx.phones.resolve(input.description) },
            `expense ${iqd(input.amount)}, ${input.category}, ${date}, "${input.description}"`,
        );
    },
});
