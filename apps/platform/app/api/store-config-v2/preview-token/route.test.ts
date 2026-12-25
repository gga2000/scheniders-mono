import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { verifyPreviewToken } from "@scheniders/shared/preview-token";
import type { RequestCaller } from "@/lib/auth/require-request-caller";

const state = vi.hoisted(() => ({ caller: null as RequestCaller | null, requirement: "" }));

vi.mock("@/lib/auth/require-request-caller", () => ({
    requireRequestCaller: async (_req: Request, requirement: string) => {
        state.requirement = requirement;
        return state.caller;
    },
}));
vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_job: string, handler: unknown) => handler }));

import { GET } from "./route";

const SECRET = "test-preview-secret";
const request = () => new NextRequest("https://app.example.com/api/store-config-v2/preview-token");

describe("GET /api/store-config-v2/preview-token", () => {
    beforeEach(() => vi.stubEnv("PREVIEW_TOKEN_SECRET", SECRET));
    afterEach(() => vi.unstubAllEnvs());

    it("signs a pass for the session's own shop, for any of its members", async () => {
        state.caller = { ok: true, userId: "u1", tenantId: "shop-a", role: "employee", platformAdmin: false, readOnly: false } as RequestCaller;
        const { data } = (await (await GET(request())).json()) as { data: { tenant_id: string; token: string } };
        expect(state.requirement).toBe("member");
        expect(data.tenant_id).toBe("shop-a");
        const read = verifyPreviewToken(data.token, SECRET);
        expect(read.ok && read.payload.tenant_id).toBe("shop-a");
    });

    it("gives nothing to someone who is not signed in", async () => {
        state.caller = { ok: false, response: NextResponse.json({ success: false }, { status: 401 }) };
        expect((await GET(request())).status).toBe(401);
    });
});
