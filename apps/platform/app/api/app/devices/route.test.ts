import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const ME = "11111111-1111-4111-8111-111111111111";
const m = vi.hoisted(() => ({
    row: null as { user_id: string; secret_hash: string; alerts_on: boolean } | null,
    upsert: vi.fn(),
    release: vi.fn(),
    limit: vi.fn(),
}));

vi.mock("@/lib/supabase-server", () => ({
    verifyAccessToken: async () => ({ user: { id: "11111111-1111-4111-8111-111111111111" }, error: null }),
    createSupabaseServiceClient: () => ({
        from: () => ({
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: m.row, error: null }) }) }),
            upsert: m.upsert,
        }),
    }),
}));
vi.mock("@/lib/auth/resolve-active-tenant", () => ({
    resolveActiveTenant: async () => ({ ok: true, tenantId: "shop-1", readOnly: false }),
}));
vi.mock("@/lib/rate-limit", async (orig) => ({ ...(await orig<typeof import("@/lib/rate-limit")>()), consumeRateLimit: m.limit }));
vi.mock("@/lib/job-monitor", () => ({ withFailureReport: (_name: string, handler: unknown) => handler }));
vi.mock("@/lib/app-devices-server", async (orig) => ({
    ...(await orig<typeof import("@/lib/app-devices-server")>()),
    releaseTokenFromOtherDevices: m.release,
}));

import { hashDeviceSecret } from "@/lib/app-devices-server";
import { POST } from "./route";

const SECRET = "b".repeat(64);
const link = (extra: object = {}) =>
    POST(
        new NextRequest("https://app.usefermi.com/api/app/devices", {
            method: "POST",
            headers: { Authorization: "Bearer t" },
            body: JSON.stringify({
                deviceId: "3f6c2a1e-8b7d-4c5e-9a10-2b3c4d5e6f70",
                secret: SECRET,
                fcmToken: "tok",
                appVersion: 7,
                label: "Pixel",
                ...extra,
            }),
        }),
    );

beforeEach(() => {
    vi.clearAllMocks();
    m.row = null;
    m.limit.mockResolvedValue({ allowed: true, remaining: 1, resetAt: null, retryAfterSeconds: 0 });
    m.upsert.mockResolvedValue({ error: null });
});

describe("POST /api/app/devices", () => {
    it("stops one person linking phones without end", async () => {
        m.limit.mockResolvedValue({ allowed: false, remaining: 0, resetAt: null, retryAfterSeconds: 60 });
        expect((await link({ confirmed: true })).status).toBe(429);
        expect(m.upsert).not.toHaveBeenCalled();
    });

    it("links nothing for an unknown phone until it is confirmed", async () => {
        expect((await link()).status).toBe(428);
        expect(m.upsert).not.toHaveBeenCalled();
        expect(m.release).not.toHaveBeenCalled();
        expect((await link({ confirmed: true })).status).toBe(200);
        expect(m.upsert).toHaveBeenCalledTimes(1);
    });

    it("asks before taking a phone linked to someone else, whose secret the sender knows", async () => {
        m.row = { user_id: "someone-else", secret_hash: hashDeviceSecret(SECRET), alerts_on: true };
        expect((await link()).status).toBe(428);
        expect(m.upsert).not.toHaveBeenCalled();
    });

    it("keeps a phone that is already this person's ringing with no question", async () => {
        m.row = { user_id: ME, secret_hash: hashDeviceSecret(SECRET), alerts_on: false };
        expect((await link()).status).toBe(200);
        expect(m.upsert.mock.calls[0][0]).toMatchObject({ user_id: ME, tenant_id: "shop-1", alerts_on: false });
    });
});
