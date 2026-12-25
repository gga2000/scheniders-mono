import * as Sentry from "@sentry/nextjs";
import type { CallToolResult, McpServer, ServerContext, ToolAnnotations } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { resolveMcpCaller, type McpCaller } from "@/lib/mcp/caller";
import { isAdminRole, type PermissionKey } from "@/lib/permissions";
import { memberHasPermission } from "@/lib/auth/member-has-permission";

/**
 * A failure the caller should read as-is: no access, not found, invalid
 * input. Anything else is unexpected, goes to Sentry, and reaches Claude as a
 * generic message.
 */
export class McpToolError extends Error {}

/**
 * The caller must hold this staff permission in their store, by the same rule
 * the app uses (role default plus the store's per-user overrides), so a
 * permission switched off for someone is off through Claude too.
 */
export async function requireWriter(caller: McpCaller, permission: PermissionKey): Promise<void> {
    if (!(await memberHasPermission(caller, permission))) {
        throw new McpToolError("Your role in this store cannot do this.");
    }
}

/** Name shown in status history and on records, so staff see the change came from Claude. */
export const actorName = (caller: McpCaller) => `${caller.displayName} (via Claude)`;

/** Money figures follow the dashboard rule: admins only. */
export function canSeeMoney(caller: McpCaller): boolean {
    return isAdminRole(caller.role);
}

export type ToolDefinition<S extends z.ZodObject> = {
    name: string;
    title: string;
    description: string;
    input: S;
    /** `write` tools are marked destructive so the client asks before running them. */
    kind: "read" | "write";
    /**
     * Still works while the store is billing-locked (Fermi A1): orders,
     * shipping, returns, and the lookups an order needs. Every other tool
     * refuses a locked store, as the dashboard shows it the lock screen.
     */
    openWhileLocked?: true;
    run: (caller: McpCaller, input: z.output<S>) => Promise<string>;
};

const LOCKED_TOOL_MESSAGE =
    "This store is locked until its bill is paid, so this tool is off. Orders, shipping and returns still work. Pay from the wallet in the app (Settings, Plan & wallet) to unlock everything at once.";

function text(body: string, isError = false): CallToolResult {
    return { content: [{ type: "text", text: body }], ...(isError ? { isError: true } : {}) };
}

/**
 * Input fields that are kept out of the log: every member of the store can
 * read activity_logs, and a large price change's confirm_token is a one-use
 * key (audit H#10).
 */
const SECRET_INPUT_FIELDS: readonly string[] = ["confirm_token"];

/** The input as it is logged: a secret field present is written as "[redacted]". */
function loggedInput(input: unknown): unknown {
    if (typeof input !== "object" || input === null || Array.isArray(input)) return input;
    const logged: Record<string, unknown> = { ...input };
    for (const field of SECRET_INPUT_FIELDS) {
        if (logged[field] !== undefined) logged[field] = "[redacted]";
    }
    return logged;
}

/**
 * Every call is written to `activity_logs` with the caller's own token, so RLS
 * checks the row is theirs and in their store. Returns false when the row could
 * not be written, so a write tool can say its change is missing from the log.
 */
async function audit(
    caller: McpCaller,
    tool: string,
    kind: "read" | "write",
    input: unknown,
    outcome: { ok: boolean; error?: string },
): Promise<boolean> {
    const { error } = await caller.db.from("activity_logs").insert({
        user_id: caller.userId,
        user_email: caller.email,
        tenant_id: caller.tenantId,
        action: "mcp.tool_call",
        entity_type: "mcp",
        entity_id: null,
        details: { source: "claude", tool, kind, client_id: caller.clientId, input: loggedInput(input), ...outcome },
        user_agent: "claude-mcp",
    });
    if (error) {
        Sentry.captureException(new Error(`MCP audit write failed: ${error.message}`), { extra: { tool } });
        return false;
    }
    return true;
}

const AUDIT_MISSING = "\n\nWarning: this change was made but could not be written to the activity log.";

/**
 * Where tools are registered: the MCP server, or a plain list for code inside
 * the app that runs a few of them itself (lib/helper).
 */
export type ToolHost = McpServer | ToolCollector;

export class ToolCollector {
    private readonly tools = new Map<string, ToolDefinition<z.ZodObject>>();

    add<S extends z.ZodObject>(def: ToolDefinition<S>): void {
        this.tools.set(def.name, { ...def, run: (caller, input) => def.run(caller, def.input.parse(input)) });
    }

    get(name: string): ToolDefinition<z.ZodObject> {
        const def = this.tools.get(name);
        if (!def) throw new Error(`No tool "${name}"`);
        return def;
    }
}

export function registerTool<S extends z.ZodObject>(server: ToolHost, def: ToolDefinition<S>): void {
    if (server instanceof ToolCollector) {
        server.add(def);
        return;
    }
    const annotations: ToolAnnotations =
        def.kind === "read"
            ? { readOnlyHint: true, openWorldHint: false }
            : { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };

    // The SDK parses the arguments with `def.input` before calling back, so the
    // value is that schema's output; its callback type cannot express a generic
    // schema, hence the one cast below.
    const schema: z.ZodObject = def.input;
    const callback = async (args: z.output<typeof schema>, ctx: ServerContext): Promise<CallToolResult> => {
        const input = args as z.output<S>;
        const resolved = await resolveMcpCaller(ctx.http?.authInfo);
        if (!resolved.ok) return text(resolved.error, true);
        const caller = resolved.caller;

        let body: string;
        try {
            if (caller.billingLocked && !def.openWhileLocked) throw new McpToolError(LOCKED_TOOL_MESSAGE);
            body = await def.run(caller, input);
        } catch (err) {
            const known = err instanceof McpToolError;
            if (!known) Sentry.captureException(err, { extra: { tool: def.name, tenantId: caller.tenantId } });
            await audit(caller, def.name, def.kind, input, { ok: false, error: err instanceof Error ? err.message : String(err) });
            return text(known ? err.message : "Something went wrong. Check the record in the app before trying again.", true);
        }
        const logged = await audit(caller, def.name, def.kind, input, { ok: true });
        return text(logged || def.kind === "read" ? body : body + AUDIT_MISSING);
    };

    server.registerTool(def.name, { title: def.title, description: def.description, inputSchema: schema, annotations }, callback);
}
