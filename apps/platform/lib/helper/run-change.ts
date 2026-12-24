import type { McpCaller } from "@/lib/mcp/caller";
import type { HelperChange, HelperRunError, HelperRunReply } from "@/lib/helper/protocol";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { canSeeMoney } from "@/lib/mcp/tool";
import { PERMISSIONS } from "@/lib/permissions";
import { logHelperChange } from "@/lib/helper/caller";
import { issueProposal, openProposal, spendProposal } from "@/lib/helper/proposal";

/** Marks the change in the stock history and on the expense. */
const NOTE = "مساعد فيرمي";

const refuse = (error: HelperRunError): HelperRunReply => ({ ok: false, error });

async function allowed(caller: McpCaller, change: HelperChange): Promise<boolean> {
    if (change.kind !== "expense") return memberHasPermission(caller, PERMISSIONS.EDIT_PRODUCTS);
    return canSeeMoney(caller) && memberHasPermission(caller, PERMISSIONS.EDIT_FINANCIALS);
}

/** The product or size as it is now; null when it is gone or in another shop. */
async function readLine(caller: McpCaller, change: Extract<HelperChange, { kind: "stock" | "price" }>) {
    const { data: product, error } = await caller.db
        .from("products")
        .select("id, price, stock_quantity")
        .eq("tenant_id", caller.tenantId)
        .eq("id", change.productId)
        .eq("is_archived", false)
        .maybeSingle();
    if (error) throw error;
    if (!product || !change.variantId) return product;
    const { data: variant, error: variantError } = await caller.db
        .from("product_variants")
        .select("id, price, stock_quantity")
        .eq("tenant_id", caller.tenantId)
        .eq("product_id", change.productId)
        .eq("id", change.variantId)
        .maybeSingle();
    if (variantError) throw variantError;
    return variant && { ...variant, price: variant.price ?? product.price };
}

/** Something moved since the card was drawn: the person approved another starting point. */
async function problem(caller: McpCaller, change: HelperChange): Promise<HelperRunError | null> {
    if (change.kind === "expense") {
        const { data, error } = await caller.db
            .from("expenses")
            .select("id")
            .eq("tenant_id", caller.tenantId)
            .eq("expense_date", change.date)
            .eq("category", change.category)
            .eq("amount", change.amount)
            .eq("description", change.description)
            .limit(1);
        if (error) throw error;
        return data.length > 0 ? "duplicate" : null;
    }
    const line = await readLine(caller, change);
    if (!line) return "stale";
    const current = change.kind === "stock" ? (line.stock_quantity ?? 0) : line.price;
    return current === change.from ? null : "stale";
}

async function apply(caller: McpCaller, change: HelperChange): Promise<void> {
    if (change.kind === "stock") {
        const line = { p_product_id: change.productId, p_variant_id: change.variantId, p_notes: NOTE };
        const { error } =
            change.reason === "count"
                ? await caller.db.rpc("set_counted_stock", { ...line, p_counted: change.to })
                : await caller.db.rpc("adjust_product_stock", { ...line, p_delta: change.to - change.from, p_reason: change.reason });
        if (error) throw error;
        return;
    }
    if (change.kind === "price") {
        const { data, error } = await caller.db
            .from(change.variantId ? "product_variants" : "products")
            .update({ price: change.to })
            .eq("tenant_id", caller.tenantId)
            .eq("id", change.variantId ?? change.productId)
            .select("id");
        if (error) throw error;
        if (data.length === 0) throw new Error("Helper price change touched no row");
        return;
    }
    const { error } = await caller.db.from("expenses").insert({
        tenant_id: caller.tenantId,
        expense_date: change.date,
        category: change.category,
        amount: change.amount,
        description: change.description,
        notes: NOTE,
    });
    if (error) throw error;
}

/** The card that puts the old value back, for as long as a card lives. An expense is removed on its own page. */
function undoOf(change: HelperChange): HelperChange | null {
    if (change.kind === "stock") return { ...change, from: change.to, to: change.from, reason: change.reason === "count" ? "count" : "other" };
    if (change.kind === "price" && change.from !== null && !change.followedProduct) return { ...change, from: change.to, to: change.from };
    return null;
}

/**
 * Runs the change on a tapped card. Rights are read again now, not when the
 * card was drawn; the card is spent before the write, so two quick taps make
 * one change.
 */
export async function runChange(caller: McpCaller, token: string): Promise<HelperRunReply> {
    const opened = openProposal(token, caller);
    if (!opened.ok) return refuse(opened.error);
    const { change, nonce } = opened;
    if (!(await allowed(caller, change))) return refuse("not_allowed");
    const spent = await spendProposal(nonce);
    if (!spent.ok) return refuse(spent.error);
    const wrong = await problem(caller, change);
    if (wrong) return refuse(wrong);

    await apply(caller, change);
    await logHelperChange(caller, change);
    const undo = undoOf(change);
    return { ok: true, ...(undo ? { undo: issueProposal(caller, undo).token } : {}) };
}
