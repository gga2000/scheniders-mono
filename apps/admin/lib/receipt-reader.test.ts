// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/* One waiting receipt read with Claude and handed to the database (admin app round 2, receipt reads itself). */

const env = vi.hoisted(() => ({ ANTHROPIC_API_KEY: undefined as string | undefined }));
vi.mock("@/lib/admin-env", () => ({ env }));

const { fileKind, readNextReceipt } = await import("./receipt-reader");

const ID = "7a1c2d3e-0000-4000-8000-000000000001";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const READING = {
  app: "qi_card",
  amount_iqd: 25000,
  transfer_no: "TX-1",
  paid_on: "2026-12-24",
  to_account: "6330 **** 9012",
  went_through: true,
  looks_real: true,
  doubt: null,
  doubt_about: "whole",
};

const saves: Record<string, unknown>[] = [];
let next: unknown;
let file: Buffer;
const db = {
  rpc: vi.fn(async (name: string, args?: Record<string, unknown>) => {
    if (name === "receipt_read_next") return { data: next, error: null };
    saves.push(args ?? {});
    return { data: { credited: args?.p_read !== null, go_ahead: args?.p_read !== null }, error: null };
  }),
  storage: { from: () => ({ download: async () => ({ data: new Blob([new Uint8Array(file)]), error: null }) }) },
} as unknown as Parameters<typeof readNextReceipt>[0];

const claude = (text: string, stop = "end_turn", status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ stop_reason: stop, content: [{ type: "thinking", thinking: "" }, { type: "text", text }] }), { status }));

beforeEach(() => {
  env.ANTHROPIC_API_KEY = "test-key";
  saves.length = 0;
  next = { id: ID, receipt_path: "shop/receipt.jpg" };
  file = PNG;
  vi.mocked(db.rpc).mockClear();
});

describe("reading the next receipt", () => {
  it("does nothing at all without a key", async () => {
    env.ANTHROPIC_API_KEY = undefined;
    const fetcher = claude("");
    expect(await readNextReceipt(db, fetcher)).toBe("no_key");
    expect(db.rpc).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("asks nobody when no receipt waits or the switch is off", async () => {
    next = null;
    const fetcher = claude("");
    expect(await readNextReceipt(db, fetcher)).toBe("nothing");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends the file as what it really is and saves the reading with the file's hash", async () => {
    const fetcher = claude(JSON.stringify(READING));
    expect(await readNextReceipt(db, fetcher)).toBe("credited");
    const body = JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    // Named .jpg, but a PNG inside: the wrong name would be refused.
    expect(body.messages[0].content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: PNG.toString("base64") } });
    expect(saves).toEqual([expect.objectContaining({ p_request_id: ID, p_read: READING, p_file_sha256: expect.stringMatching(/^[0-9a-f]{64}$/) })]);
  });

  it.each([
    ["a refusal", claude("", "refusal")],
    ["a cut answer", claude('{"app": "qi_', "max_tokens")],
    ["an answer off the shape", claude('{"app": "bank"}')],
    ["Claude being down", claude("", "end_turn", 529)],
  ])("%s is a failed read, never a pass", async (_what, fetcher) => {
    await expect(readNextReceipt(db, fetcher)).rejects.toThrow();
    expect(saves).toEqual([expect.objectContaining({ p_request_id: ID, p_read: null })]);
  });

  it("never sends a file that is not a photo or a PDF", async () => {
    file = Buffer.from("<html>");
    const fetcher = claude("");
    await expect(readNextReceipt(db, fetcher)).rejects.toThrow("not a photo");
    expect(fetcher).not.toHaveBeenCalled();
    expect(fileKind(Buffer.from("%PDF-1.7"))).toBe("application/pdf");
  });
});
