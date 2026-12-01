import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
  createSupabaseServiceClient: vi.fn(),
}));

const limiter = vi.hoisted(() => ({
  consumeRateLimit: vi.fn(),
  clientIp: () => "1.2.3.4",
}));
vi.mock("@/lib/rate-limit", () => limiter);

import { GET, POST } from "./route";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";

const UUID = "a1b2c3d4-e5f6-4789-ab12-cd34ef567890";

/** Chainable select-builder whose terminal (.limit) resolves to `result`. */
function selectChain(result: unknown) {
  const p = Promise.resolve(result);
  const b: Record<string, unknown> = {};
  b.select = () => b;
  b.eq = () => b;
  b.order = () => b;
  b.limit = () => p;
  return b;
}

beforeEach(() => {
  vi.clearAllMocks();
  limiter.consumeRateLimit.mockResolvedValue({ allowed: true, remaining: 4 });
});

describe("GET /api/reviews", () => {
  it("400s on a missing/invalid query", async () => {
    const res = await GET(new Request("http://x/api/reviews"));
    expect(res.status).toBe(400);
  });

  it("returns approved reviews + computed summary", async () => {
    (createSupabaseServerClient as ReturnType<typeof vi.fn>).mockResolvedValue({
      from: () => selectChain({ data: [{ rating: 5 }, { rating: 3 }], error: null }),
    });
    const res = await GET(
      new Request(`http://x/api/reviews?product_id=${UUID}&tenant_id=${UUID}`),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.summary.count).toBe(2);
    expect(json.summary.average).toBe(4); // (5+3)/2
    expect(json.reviews).toHaveLength(2);
  });
});

function serviceMock(opts: {
  product: unknown;
  insertSpy?: ReturnType<typeof vi.fn>;
  uploadSpy?: ReturnType<typeof vi.fn>;
}) {
  const insertSpy = opts.insertSpy ?? vi.fn(() => Promise.resolve({ error: null }));
  const uploadSpy = opts.uploadSpy ?? vi.fn(() => Promise.resolve({ error: null }));
  return {
    storage: { from: () => ({ upload: uploadSpy }) },
    from: (table: string) => {
      if (table === "products") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({ data: opts.product, error: null }),
              }),
            }),
          }),
        };
      }
      return { insert: insertSpy };
    },
  };
}

function postForm(fields: Record<string, string>): Request {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return new Request("http://x/api/reviews", { method: "POST", body: fd });
}

describe("POST /api/reviews", () => {
  it("400s when rating is missing", async () => {
    const res = await POST(postForm({ tenant_id: UUID, product_id: UUID }));
    expect(res.status).toBe(400);
  });

  it("429s past the per-caller limit before touching storage", async () => {
    limiter.consumeRateLimit.mockResolvedValueOnce({ allowed: false, remaining: 0 });
    const form = new FormData();
    form.set("tenant_id", UUID);
    form.set("product_id", UUID);
    form.set("rating", "5");
    form.set("author_name", "Ali");
    form.set("body", "great");
    const res = await POST(new Request("http://x/api/reviews", { method: "POST", body: form }));
    expect(res.status).toBe(429);
    expect(createSupabaseServiceClient).not.toHaveBeenCalled();
    expect(limiter.consumeRateLimit).toHaveBeenCalledWith(`reviews:ip:${UUID}:1.2.3.4`, 5, 3600, "fail-closed");
  });

  it("404s for an unknown product", async () => {
    (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(
      serviceMock({ product: null }),
    );
    const res = await POST(
      postForm({ tenant_id: UUID, product_id: UUID, rating: "5" }),
    );
    expect(res.status).toBe(404);
  });

  it("inserts a pending review on a valid submission", async () => {
    const insertSpy = vi.fn((_row: { status: string; rating: number }) =>
      Promise.resolve({ error: null }),
    );
    (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(
      serviceMock({ product: { id: UUID }, insertSpy }),
    );
    const res = await POST(
      postForm({
        tenant_id: UUID,
        product_id: UUID,
        rating: "5",
        author_name: "Ali",
        body: "Great product",
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.pending).toBe(true);
    expect(insertSpy).toHaveBeenCalledTimes(1);
    const inserted = insertSpy.mock.calls[0][0];
    expect(inserted.status).toBe("pending");
    expect(inserted.rating).toBe(5);
  });
});

describe("POST /api/reviews photos", () => {
  const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46];
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d];
  const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0];
  type Upload = (path: string, bytes: Buffer, opts: { contentType: string }) => Promise<{ error: null }>;
  const file = (bytes: number[] | string, name: string, type: string) =>
    new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], name, { type });

  function postWithPhoto(photo: File): Request {
    const fd = new FormData();
    fd.set("tenant_id", UUID);
    fd.set("product_id", UUID);
    fd.set("rating", "5");
    fd.append("photos", photo);
    return new Request("http://x/api/reviews", { method: "POST", body: fd });
  }

  it.each([
    ["a web page", file("<!doctype html><script>alert(1)</script>", "a.jpg", "image/jpeg")],
    ["an SVG", file("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", "a.png", "image/png")],
    ["a GIF, which the bucket does not take", file(GIF, "a.webp", "image/webp")],
    ["bytes of no kind at all", file([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "a.jpg", "image/jpeg")],
  ])("refuses %s declared as a photo, before touching the database or storage", async (_name, photo) => {
    const res = await POST(postWithPhoto(photo));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Unsupported image type" });
    expect(createSupabaseServiceClient).not.toHaveBeenCalled();
  });

  it("stores a real photo under the type its bytes show, not the declared one", async () => {
    const uploadSpy = vi.fn<Upload>(() => Promise.resolve({ error: null }));
    const insertSpy = vi.fn<(row: { photo_paths: string[] }) => Promise<{ error: null }>>(() => Promise.resolve({ error: null }));
    (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(
      serviceMock({ product: { id: UUID }, insertSpy, uploadSpy }),
    );
    const res = await POST(postWithPhoto(file(PNG, "photo.jpg", "image/jpeg")));
    expect(res.status).toBe(200);
    expect(uploadSpy).toHaveBeenCalledTimes(1);
    const [path, bytes, opts] = uploadSpy.mock.calls[0];
    expect(path).toMatch(new RegExp(`^${UUID}/${UUID}/[0-9a-f-]{36}\\.png$`));
    expect(opts.contentType).toBe("image/png");
    expect([...bytes]).toEqual(PNG);
    expect(insertSpy.mock.calls[0][0].photo_paths).toEqual([path]);
  });

  it("takes a photo sent with no declared type when its bytes are a JPEG", async () => {
    const uploadSpy = vi.fn<Upload>(() => Promise.resolve({ error: null }));
    (createSupabaseServiceClient as ReturnType<typeof vi.fn>).mockReturnValue(
      serviceMock({ product: { id: UUID }, uploadSpy }),
    );
    const res = await POST(postWithPhoto(file(JPEG, "photo", "")));
    expect(res.status).toBe(200);
    expect(uploadSpy.mock.calls[0][2].contentType).toBe("image/jpeg");
    expect(uploadSpy.mock.calls[0][0]).toMatch(/\.jpg$/);
  });
});
