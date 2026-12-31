import { instrument, PostHog, type MCPAnalyticsOptions } from "@posthog/mcp";
import type { McpServer } from "@modelcontextprotocol/server";
import * as Sentry from "@sentry/nextjs";
import { env } from "@/lib/env";

/**
 * Counts how Claude uses the store tools, in PostHog (MCP analytics): which
 * tool ran, how long it took, and whether it failed.
 *
 * Only that. A tool's input and its answer hold shoppers' names, numbers and
 * addresses and the shop's money, and an error can repeat them, so none of the
 * three is sent. PostHog would also add three arguments to every tool; they are
 * off, so Claude sees the tools exactly as we wrote them, and it is never asked
 * to describe the merchant's request in words of its own.
 */
export const MCP_ANALYTICS_OPTIONS: MCPAnalyticsOptions = {
    captureParameters: false,
    captureResponses: false,
    captureErrorMessages: false,
    // lib/mcp/tool.ts already reports an unexpected failure to Sentry.
    enableExceptionAutocapture: false,
    context: false,
    captureModel: false,
    enableConversationId: false,
};

/** One client for the life of the function; none until both settings are there. */
const posthog =
    env.POSTHOG_PROJECT_TOKEN && env.POSTHOG_HOST ? new PostHog(env.POSTHOG_PROJECT_TOKEN, { host: env.POSTHOG_HOST }) : null;

/** mcp-handler builds a server for every request, so this runs on each. */
export function countToolCalls(server: McpServer): void {
    if (posthog) instrument(server, posthog, MCP_ANALYTICS_OPTIONS);
}

/** Sends what the request counted. Vercel freezes the function once it has answered, so nothing may wait in the queue. */
export async function sendToolCounts(): Promise<void> {
    try {
        await posthog?.flush();
    } catch (error) {
        // The tool has answered already: a lost count is ours to know about, not the merchant's.
        Sentry.captureException(error, { level: "warning", tags: { feature: "mcp-analytics" } });
    }
}
