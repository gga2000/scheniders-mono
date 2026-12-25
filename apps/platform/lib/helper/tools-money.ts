import { registerFinanceTools } from "@/lib/mcp/tools/finance";
import { ToolCollector } from "@/lib/mcp/tool";
import { hidePhones } from "@/lib/helper/phones";
import type { HelperTool } from "@/lib/helper/tool";

/**
 * Profit and expenses, by the same code as the Claude connector, so the two
 * can never tell a merchant different numbers. Each refuses anyone but the
 * store's admins on its own as well.
 */
const finance = new ToolCollector();
registerFinanceTools(finance);

export const moneyTools: HelperTool[] = ["profit_report", "list_expenses"].map((name) => {
    const { description, input, run } = finance.get(name);
    return { name, doing: "money", description, input, run: async (ctx, given) => hidePhones(await run(ctx.caller, given)) };
});
