import { memberHasPermission } from "@/lib/auth/member-has-permission";
import type { McpCaller } from "@/lib/mcp/caller";
import { canAccessRoute, getRouteRule } from "@/lib/route-permissions";

/** Whether this person may open the page `href` leads to, by the app's own route rules: an answer never points at a page that turns them away. */
export async function canOpenPage(caller: McpCaller, href: string): Promise<boolean> {
    const path = href.split("?")[0];
    if (canAccessRoute(path, caller.role, [])) return true;
    const permission = getRouteRule(path)?.permission;
    return permission !== undefined && memberHasPermission(caller, permission);
}
