import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import type { McpCaller } from "@/lib/mcp/caller";
import { McpToolError, actorName, registerTool, requireWriter } from "@/lib/mcp/tool";
import { PERMISSIONS } from "@/lib/permissions";
import { findProduct, pickVariant, productRefSchema, variantRefSchema, type CatalogProduct, type CatalogVariant } from "@/lib/mcp/products";
import { orderPhone } from "@/lib/mcp/orders";
import { iqd } from "@/lib/mcp/format";
import {
    issuePriceConfirmToken,
    PRICE_CONFIRM_TTL_SECONDS,
    redeemPriceConfirmToken,
    type PriceChangePatch,
    type PriceConfirmRefusal,
} from "@/lib/mcp/price-confirm";

/** A price moving below half or above double its current value needs the confirm_token its preview returns. */
const PRICE_JUMP = 2;

/** Whether a price moving from `from` to `to` is a large change: below half, more than double, or to nothing. */
function largeMove(from: number | null, to: number | null): boolean {
    if (from === null || from <= 0 || to === null) return false;
    return to === 0 || to * PRICE_JUMP < from || to > from * PRICE_JUMP;
}

/** The first price of `seen` that a move to `to` is a large change from, or null. */
function largeFrom(seen: readonly (number | null)[], to: number | null): number | null {
    return seen.find((from) => largeMove(from, to)) ?? null;
}

/** How far back a price counts (audit N-03): a day. */
const PRICE_DAY_MS = 24 * 60 * 60 * 1000;

/** A numeric column: a number, or text when PostgREST keeps the precision. */
const amount = z.union([z.number(), z.string().trim().regex(/^-?\d+(\.\d+)?$/).transform(Number)]).nullable().catch(null);
const PriceHistoryRow = z.object({ variant_id: z.string().nullable().catch(null), old_price: amount, new_price: amount });
const WebsitePriceChange = z.object({
    changes_json: z
        .object({ website_price: z.object({ before: amount, after: amount }).optional().catch(undefined) })
        .nullable()
        .catch(null),
});

/**
 * Every price the line had in the last day, in the app and on the website,
 * from the history the database records with each change (product_price_history
 * for the price, product_activity_log for the website price). Throws when the
 * history cannot be read: a change is never let through unchecked.
 *
 * - app: the line's own prices. A variant counts the product's prices only
 *   when it has no price of its own now (it then charges the product's);
 *   another variant's prices never count.
 * - website: what the website charges (apps/storefront/lib/catalogue-line.ts).
 *   A variant with a price of its own charges that, so the list is its app
 *   prices; else the product's website prices, plus the app prices only when
 *   the product has no website price now (the website then charges the app's).
 */
async function dayPrices(caller: McpCaller, product: CatalogProduct, variant: CatalogVariant | null): Promise<{ app: number[]; website: number[] }> {
    const since = new Date(Date.now() - PRICE_DAY_MS).toISOString();
    const [history, activity] = await Promise.all([
        caller.db
            .from("product_price_history")
            .select("variant_id, old_price, new_price")
            .eq("tenant_id", caller.tenantId)
            .eq("product_id", product.id)
            .gte("created_at", since),
        caller.db
            .from("product_activity_log")
            .select("changes_json")
            .eq("tenant_id", caller.tenantId)
            .eq("product_id", product.id)
            .gte("created_at", since),
    ]);
    if (history.error || activity.error) {
        console.error("[mcp] could not read the day's prices:", history.error?.message ?? activity.error?.message);
        throw new McpToolError("The day's prices for this product could not be checked right now. Nothing changed; try again in a minute.");
    }
    const known = (values: (number | null)[]) => values.filter((value): value is number => value !== null);
    // The line's app price is the product's (the rows without a variant_id):
    // the line is the product, or a variant with no price of its own.
    const onProductPrice = variant === null || variant.price === null;
    const app = known(
        (history.data ?? []).flatMap((row: unknown) => {
            const parsed = PriceHistoryRow.safeParse(row);
            if (!parsed.success) return [];
            const { variant_id, old_price, new_price } = parsed.data;
            const counts = variant_id === null ? onProductPrice : variant_id === variant?.id;
            return counts ? [old_price, new_price] : [];
        }),
    );
    if (!onProductPrice) return { app, website: app };
    const websitePrices = known(
        (activity.data ?? []).flatMap((row: unknown) => {
            const change = WebsitePriceChange.safeParse(row);
            const moved = change.success ? change.data.changes_json?.website_price : undefined;
            return moved ? [moved.before, moved.after] : [];
        }),
    );
    return { app, website: product.website_price === null ? [...app, ...websitePrices] : websitePrices };
}

const NEW_PREVIEW = "Nothing changed. Call again without confirm_token for a new preview, and show it to the user.";
const CONFIRM_REFUSED: Record<PriceConfirmRefusal, string> = {
    mismatch: `That confirm_token is not for this exact change (the same product and the same fields with the same values). ${NEW_PREVIEW}`,
    expired: `That confirm_token has expired. ${NEW_PREVIEW}`,
    used: `That confirm_token was already used. ${NEW_PREVIEW}`,
    unavailable: "The confirmation could not be checked right now. Nothing changed; try again in a minute.",
};

/** The reasons the products page offers for a manual stock change (a shelf count is set_stock_count). */
const STOCK_REASONS = ["received", "damaged", "sold", "other"] as const;

/** Postgres refuses with 42501 when the role lacks products.edit; say so plainly. */
function stockError(error: { code?: string; message: string }): Error {
    if (error.code === "42501") return new McpToolError("Your role in this store cannot change stock.");
    if (error.code === "P0002") return new McpToolError("That variant does not belong to this product.");
    if (/stock cannot go below zero/i.test(error.message)) {
        return new McpToolError("Stock cannot go below zero; nothing changed. Check the current stock and try a smaller change.");
    }
    return new Error(error.message);
}

function label(product: CatalogProduct, variant: CatalogVariant | null): string {
    return variant ? `${product.name} — ${variant.name}` : product.name;
}

export function registerCatalogWriteTools(server: McpServer): void {
    registerTool(server, {
        name: "update_product",
        title: "Change price or visibility",
        kind: "write",
        description:
            "Change a product's (or one variant's) price and compare-at price, the website's own price, or show/hide the product in the store. " +
            "A price that drops below half or more than doubles, in the app or on the website (website_price, or price where the website has no " +
            "price of its own), from its current price or from any price it had in the last 24 hours, " +
            "returns a preview and a confirm_token first; show the preview to the user and, only if they agree, call again " +
            `with exactly the same change and that confirm_token (it works once, for ${PRICE_CONFIRM_TTL_SECONDS / 60} minutes).`,
        input: z
            .object({
                product: productRefSchema,
                variant: variantRefSchema.optional(),
                price: z.number().int().min(1).max(100_000_000).optional(),
                compare_at_price: z
                    .number()
                    .int()
                    .min(0)
                    .max(100_000_000)
                    .nullable()
                    .optional()
                    .describe("The struck-through 'was' price; null removes it"),
                website_price: z
                    .number()
                    .int()
                    .min(1)
                    .max(100_000_000)
                    .nullable()
                    .optional()
                    .describe("The price the website charges when it differs from `price`; null makes the website charge `price`. Not per variant"),
                visible: z.boolean().optional().describe("Show (true) or hide (false) the product in the store; not per variant"),
                confirm_token: z
                    .string()
                    .trim()
                    .max(200)
                    .optional()
                    .describe("Only the confirm_token a large price change's preview returned, once the user agreed to that change"),
            })
            .refine(
                (v) => v.price !== undefined || v.compare_at_price !== undefined || v.website_price !== undefined || v.visible !== undefined,
                "Give a price, compare_at_price, website_price or visible",
            )
            .refine((v) => !(v.variant && v.visible !== undefined), "Visibility is set on the product, not a variant")
            .refine((v) => !(v.variant && v.website_price !== undefined), "The website price is set on the product, not a variant"),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.EDIT_PRODUCTS);
            const { product, variants } = await findProduct(caller, input.product);
            // Without a variant the change is to the product's base price, which
            // variants without a price of their own inherit.
            const variant = input.variant !== undefined ? pickVariant(product, variants, input.variant) : null;
            const current = variant ?? product;
            const oldPrice = variant ? (variant.price ?? product.price) : product.price;

            const patch: Record<string, number | boolean | null> = {};
            const changes: Record<string, { from: unknown; to: unknown }> = {};
            const set = (key: string, from: number | boolean | null, to: number | boolean | null) => {
                if ((from ?? null) === (to ?? null)) return;
                patch[key] = to;
                changes[key] = { from: from ?? null, to: to ?? null };
            };
            if (input.price !== undefined) set("price", oldPrice, input.price);
            if (input.compare_at_price !== undefined) set("compare_at_price", current.compare_at_price, input.compare_at_price);
            if (input.website_price !== undefined) set("website_price", product.website_price, input.website_price);
            if (input.visible !== undefined) set("is_visible", product.is_visible, input.visible);
            if (Object.keys(patch).length === 0) return `${label(product, variant)} already has those values; nothing changed.`;

            const newPrice = (patch.price as number | undefined) ?? oldPrice;
            const newCompare = "compare_at_price" in patch ? (patch.compare_at_price as number | null) : current.compare_at_price;
            if (newCompare !== null && newPrice !== null && newCompare <= newPrice) {
                throw new McpToolError(`The compare-at price (${iqd(newCompare)}) must be higher than the price (${iqd(newPrice)}).`);
            }

            const summary = Object.entries(changes).map(([key, c]) =>
                key === "is_visible"
                    ? `  ${c.to ? "show in store" : "hide from store"}`
                    : `  ${key.replace(/_/g, " ")}: ${c.from === null ? "none" : iqd(Number(c.from))} → ${c.to === null ? "none" : iqd(Number(c.to))}`,
            );
            // What the website charges, before and after: a variant's own
            // price, else the product's website price, else its price
            // (apps/storefront/lib/catalogue-line.ts). A website price set or
            // cleared moves it with no change to `price`.
            const websitePriceAfter = "website_price" in patch ? (patch.website_price as number | null) : product.website_price;
            const shopBefore = (variant ? variant.price : null) ?? product.website_price ?? product.price;
            const shopAfter = variant
                ? (("price" in patch ? (patch.price as number) : variant.price) ?? product.website_price ?? product.price)
                : (websitePriceAfter ?? newPrice);
            // Audit N-03: against the current price alone, a run of drops each
            // just under half (100,000 → 50,000 → 25,000 …) needed no token.
            // A price is also checked against every price the line had in the
            // last day: the highest catches a run of drops, the lowest a run
            // of rises.
            const appMoves = "price" in patch;
            const websiteMoves = shopAfter !== shopBefore;
            const day = appMoves || websiteMoves ? await dayPrices(caller, product, variant) : { app: [], website: [] };
            const appFrom = appMoves ? largeFrom([oldPrice, ...day.app], newPrice) : null;
            const websiteFrom = websiteMoves ? largeFrom([shopBefore, ...day.website], shopAfter) : null;
            const earlier = [
                ...(appFrom !== null && appFrom !== oldPrice ? [`  in the last 24 hours the price was ${iqd(appFrom)}`] : []),
                ...(websiteFrom !== null && websiteFrom !== shopBefore ? [`  in the last 24 hours the website charged ${iqd(websiteFrom)}`] : []),
            ];
            const jump = appFrom !== null || websiteFrom !== null;
            if (jump) {
                // The token is bound to this whole change: a confirming call that
                // adds, leaves out or changes any field is refused.
                const frozen: PriceChangePatch = { ...patch };
                const change = { tenantId: caller.tenantId, userId: caller.userId, productId: product.id, variantId: variant?.id ?? null, patch: frozen };
                if (!input.confirm_token) {
                    return [
                        `Preview — nothing changed yet. ${label(product, variant)}:`,
                        ...summary,
                        ...earlier,
                        `⚠ This is a large price change${earlier.length > 0 ? " over the day" : ""}. Show it to the user. Only if they agree, call again with the same change and ` +
                            `confirm_token: "${issuePriceConfirmToken(change)}" (works once, for ${PRICE_CONFIRM_TTL_SECONDS / 60} minutes).`,
                    ].join("\n");
                }
                const confirmed = await redeemPriceConfirmToken(input.confirm_token, change);
                if (!confirmed.ok) throw new McpToolError(CONFIRM_REFUSED[confirmed.reason]);
            }

            const { data: changed, error } = await caller.db
                .from(variant ? "product_variants" : "products")
                .update(patch)
                .eq("tenant_id", caller.tenantId)
                .eq("id", current.id)
                .select("id");
            if (error) throw error;
            if (!changed || changed.length === 0) throw new McpToolError("Your role in this store cannot edit products.");

            // The database records the price history and the product's activity log
            // with the update itself, for a variant price too.

            // The website charges its own price over `price` when one is set.
            const websiteNote =
                !variant && "price" in patch && websitePriceAfter !== null
                    ? `⚠ The website still charges its own price, ${iqd(websitePriceAfter)}. To charge ${iqd(newPrice ?? 0)} online too, call again with website_price: null.`
                    : null;

            return [`Updated ${label(product, variant)}:`, ...summary, ...(websiteNote ? [websiteNote] : [])].join("\n");
        },
    });

    registerTool(server, {
        name: "adjust_stock",
        title: "Add or remove stock",
        kind: "write",
        description:
            "Add stock (positive change, e.g. a delivery received) or remove it (negative, e.g. damaged), with a reason. " +
            "The change applies to the current stock, exactly like the products page. For a shelf count use set_stock_count. " +
            "Stock cannot go below zero: removing more than is in stock is refused (use set_stock_count to correct a wrong number).",
        input: z.object({
            product: productRefSchema,
            variant: variantRefSchema.optional(),
            change: z.number().int().min(-100_000).max(100_000).refine((n) => n !== 0, "The change cannot be zero"),
            reason: z.enum(STOCK_REASONS),
            notes: z.string().trim().max(300).optional(),
        }),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.EDIT_PRODUCTS);
            const { product, variants } = await findProduct(caller, input.product);
            const variant = pickVariant(product, variants, input.variant);
            const before = (variant ?? product).stock_quantity ?? 0;
            // The database refuses a manual change that lowers stock below zero.
            if (input.change < 0 && before + input.change < 0) {
                throw new McpToolError(
                    `${label(product, variant)} has ${before} in stock, so ${-input.change} cannot be removed. ` +
                        "Nothing changed. If the stock number is wrong, correct it with set_stock_count.",
                );
            }

            const { data, error } = await caller.db.rpc("adjust_product_stock", {
                p_product_id: product.id,
                p_variant_id: variant?.id ?? null,
                p_delta: input.change,
                p_reason: input.reason,
                p_notes: [input.notes, "via Claude"].filter(Boolean).join(" — "),
            });
            if (error) throw stockError(error);
            return `${label(product, variant)}: stock ${input.change > 0 ? "+" : ""}${input.change} (${input.reason}), now ${data}.`;
        },
    });

    registerTool(server, {
        name: "set_stock_count",
        title: "Set stock from a shelf count",
        kind: "write",
        description:
            "Set stock to the number counted on the shelf, exactly like the products page; the difference is logged as a count. " +
            "`pile` picks new units (default) or open-box units. Count every box on the shelf, including ones held by confirmed " +
            "orders that have not shipped; for open box the app subtracts those itself.",
        input: z.object({
            product: productRefSchema,
            variant: variantRefSchema.optional(),
            pile: z.enum(["new", "open_box"]).default("new"),
            counted: z.number().int().min(0).max(1_000_000),
            notes: z.string().trim().max(300).optional(),
        }),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.EDIT_PRODUCTS);
            const { product, variants } = await findProduct(caller, input.product);
            const variant = pickVariant(product, variants, input.variant);
            const notes = [input.notes, "via Claude"].filter(Boolean).join(" — ");

            if (input.pile === "open_box") {
                const before = (variant ?? product).open_box_quantity ?? 0;
                const { data, error } = await caller.db.rpc("set_counted_open_box", {
                    p_product_id: product.id,
                    p_variant_id: variant?.id ?? null,
                    p_counted: input.counted,
                    p_notes: notes,
                });
                if (error) throw stockError(error);
                const after = data as number;
                const held = input.counted - after;
                return (
                    `${label(product, variant)}: open box ${input.counted} on the shelf` +
                    (held > 0 ? `, ${held} held by confirmed orders` : "") +
                    `. Open box left ${before} → ${after}.`
                );
            }

            const before = (variant ?? product).stock_quantity ?? 0;
            if (before === input.counted) return `${label(product, variant)} already has ${before} in stock; nothing changed.`;

            const { error } = await caller.db.rpc("set_counted_stock", {
                p_product_id: product.id,
                p_variant_id: variant?.id ?? null,
                p_counted: input.counted,
                p_notes: notes,
            });
            if (error) throw stockError(error);
            return `${label(product, variant)}: stock ${before} → ${input.counted} (counted).`;
        },
    });

    registerTool(server, {
        name: "blacklist_customer",
        title: "Blacklist a customer",
        kind: "write",
        description:
            "Add a phone number to the store's blacklist with a reason, so new orders from it are flagged. Claude cannot remove a number; do that in the app.",
        input: z.object({
            phone: z.string().trim().min(7).max(30),
            reason: z.string().trim().min(2).max(200),
            notes: z.string().trim().max(500).optional(),
        }),
        async run(caller, input) {
            await requireWriter(caller, PERMISSIONS.BLOCK_CUSTOMERS);
            const phone = orderPhone(input.phone, "Phone");
            const { data: existing, error: findError } = await caller.db
                .from("blacklist")
                .select("phone, reason")
                .eq("tenant_id", caller.tenantId)
                .like("phone", `%${phone.slice(-10)}`)
                .limit(1);
            if (findError) throw findError;
            if (existing && existing.length > 0) return `${phone} is already blacklisted: ${existing[0].reason}`;

            const { error } = await caller.db.from("blacklist").insert({
                tenant_id: caller.tenantId,
                phone,
                reason: input.reason,
                notes: input.notes ?? null,
                added_by: actorName(caller),
            });
            if (error) throw error;
            return `Blacklisted ${phone}: ${input.reason}.`;
        },
    });
}
