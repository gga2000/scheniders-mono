import { after } from "next/server";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { withMcpSessionHeader } from "@posthog/mcp";
import { countToolCalls, sendToolCounts } from "@/lib/mcp/analytics";
import { MCP_INSTRUCTIONS, MCP_SERVER_CAPABILITIES, MCP_SERVER_INFO, registerPlatformTools } from "@/lib/mcp/server";
import { verifyMcpToken } from "@/lib/mcp/caller";
import { withFailureReport } from "@/lib/job-monitor";

/**
 * Claude (MCP) connector for the platform app. Middleware does not run on
 * `/api`, so this route authenticates every request itself: `withMcpAuth`
 * answers 401 with a challenge pointing at the protected-resource metadata,
 * and the tools resolve the caller's store on every call.
 */
const handler = createMcpHandler(
    (server) => {
        countToolCalls(server);
        registerPlatformTools(server);
    },
    {
        serverInfo: MCP_SERVER_INFO,
        instructions: MCP_INSTRUCTIONS,
        capabilities: MCP_SERVER_CAPABILITIES,
    },
);

const counted = withMcpSessionHeader((req: Request) => {
    after(sendToolCounts);
    return handler(req);
});

const authed = withMcpAuth(counted, verifyMcpToken, {
    required: true,
    // The path-suffixed document names this endpoint as the resource (RFC 9728 §3.1).
    resourceMetadataPath: "/.well-known/oauth-protected-resource/api/mcp",
});

export const runtime = "nodejs";
export const maxDuration = 60;

export const GET = withFailureReport("api/mcp GET", authed);
export const POST = withFailureReport("api/mcp POST", authed);
