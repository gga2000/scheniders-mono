import type { McpCaller } from "@/lib/mcp/caller";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { canSeeMoney } from "@/lib/mcp/tool";
import { PERMISSIONS } from "@/lib/permissions";
import type { HelperTool } from "@/lib/helper/tool";
import { moneyTools } from "@/lib/helper/tools-money";
import { proposeExpense, proposePrice, proposeStock } from "@/lib/helper/tools-propose";
import { findOrders, howTo, shopNumbers, stock, waitingNow } from "@/lib/helper/tools-read";

/**
 * The tools this person gets. A tool they may not use is never offered, so
 * the model cannot be talked into it; each change is checked again when its
 * card is tapped.
 */
export async function toolsFor(caller: McpCaller): Promise<HelperTool[]> {
    const money = canSeeMoney(caller);
    const [products, expenses] = await Promise.all([
        memberHasPermission(caller, PERMISSIONS.EDIT_PRODUCTS),
        money ? memberHasPermission(caller, PERMISSIONS.EDIT_FINANCIALS) : false,
    ]);
    return [
        shopNumbers,
        findOrders,
        waitingNow,
        stock,
        howTo,
        ...(money ? moneyTools : []),
        ...(products ? [proposeStock, proposePrice] : []),
        ...(expenses ? [proposeExpense] : []),
    ];
}
