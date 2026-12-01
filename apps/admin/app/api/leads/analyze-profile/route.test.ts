import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

/*
 * Audit F-06: the body was cast, not checked. A handle that was not text
 * answered 500, and a handle of any length went on to the paid RapidAPI
 * look-up.
 */

vi.mock("@/lib/api-auth", () => ({
  requireBearerAdmin: async () => ({ user: { id: "staff-1", email: "noor@fermi.test" }, role: "support_staff" }),
}));
const limiter = vi.hoisted(() => ({ refuse: false, counted: 0 }));
vi.mock("@/lib/staff-rate-limit", () => ({
  staffRateLimit: async () => {
    limiter.counted += 1;
    return limiter.refuse ? NextResponse.json({ error: "Too many" }, { status: 429 }) : null;
  },
}));

/** What RapidAPI was asked, by endpoint and username. */
const asked: Array<{ endpoint: string; username: string | null }> = [];
const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
  const endpoint = String(url).split("/").pop() ?? "";
  asked.push({ endpoint, username: new URLSearchParams(String(init?.body ?? "")).get("username_or_url") });
  const body = endpoint.startsWith("ig_get_fb_profile")
    ? { username: "kut.perfumes", full_name: "Kut Perfumes", follower_count: 1200, media_count: 40, biography: "" }
    : { posts: [], reels: [] };
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
});

vi.stubEnv("RAPIDAPI_KEY", "test-key");
vi.stubGlobal("fetch", fetchMock);
const { POST } = await import("./route");

const analyze = (body: unknown) =>
  POST(
    new NextRequest("http://admin.test/api/leads/analyze-profile", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  asked.length = 0;
  fetchMock.mockClear();
  limiter.refuse = false;
  limiter.counted = 0;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/leads/analyze-profile", () => {
  it("looks up an Instagram handle, trimmed, and answers the profile", async () => {
    const res = await analyze({ platform: "instagram", handle: "  @kut.perfumes  " });

    expect(res.status).toBe(200);
    expect((await res.json()).profile).toMatchObject({ handle: "kut.perfumes", follower_count: 1200 });
    expect(new Set(asked.map((a) => a.username))).toEqual(new Set(["kut.perfumes"]));
    expect(limiter.counted).toBe(1);
  });

  it.each([
    ["a handle that is not text", { platform: "instagram", handle: 12345 }],
    ["a handle that is an object", { platform: "instagram", handle: { $gt: "" } }],
    ["no handle", { platform: "instagram" }],
    ["an empty handle", { platform: "instagram", handle: "   " }],
    ["a handle that names no account", { platform: "instagram", handle: "@" }],
    ["a handle of more than 200 letters", { platform: "instagram", handle: "a".repeat(201) }],
    ["another platform", { platform: "tiktok", handle: "kut.perfumes" }],
    ["no platform", { handle: "kut.perfumes" }],
    ["a body that is not JSON", "handle=kut"],
    ["a list", [{ platform: "instagram", handle: "kut" }]],
  ])("answers 400 for %s, asks RapidAPI nothing and costs no try", async (_name, body) => {
    const res = await analyze(body);

    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe("string");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(limiter.counted).toBe(0);
  });

  it("says Instagram is the only platform, without repeating what was sent", async () => {
    const res = await analyze({ platform: "<b>tiktok</b>", handle: "kut" });

    expect(await res.json()).toEqual({ error: "Profile analysis is currently available for Instagram only." });
  });

  it("takes a handle of 200 letters", async () => {
    expect((await analyze({ platform: "instagram", handle: "a".repeat(200) })).status).toBe(200);
  });

  it("looks nothing up past the staff login's limit", async () => {
    limiter.refuse = true;

    expect((await analyze({ platform: "instagram", handle: "kut.perfumes" })).status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
