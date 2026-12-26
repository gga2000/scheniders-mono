import { describe, expect, it, vi } from "vitest";
import { withReceiptLinks } from "./receipt-links";

type Client = Parameters<typeof withReceiptLinks>[0];
const createSignedUrls = vi.fn();
const from = vi.fn(() => ({ createSignedUrls }));
const supabase = { storage: { from } } as unknown as Client;

describe("links to receipt files", () => {
  it("gives each row a link to its own file, for 15 minutes, and never its storage path", async () => {
    // The storage answers in its own order, and says nothing useful about a file that is gone.
    createSignedUrls.mockResolvedValueOnce({
      data: [
        { path: "b/2.pdf", signedUrl: "https://files.test/2" },
        { path: "a/1.jpg", signedUrl: "https://files.test/1" },
        { path: null, signedUrl: "", error: "Object not found" },
      ],
      error: null,
    });
    const rows = await withReceiptLinks(supabase, [
      { id: "one", receipt_path: "a/1.jpg" },
      { id: "card", receipt_path: null },
      { id: "two", receipt_path: "b/2.pdf" },
      { id: "gone", receipt_path: "c/3.jpg" },
    ]);
    expect(from).toHaveBeenCalledWith("wallet-receipts");
    expect(createSignedUrls).toHaveBeenCalledWith(["a/1.jpg", "b/2.pdf", "c/3.jpg"], 900);
    expect(rows).toEqual([
      { id: "one", receipt_url: "https://files.test/1", receipt_kind: "image" },
      { id: "card", receipt_url: null, receipt_kind: "image" },
      { id: "two", receipt_url: "https://files.test/2", receipt_kind: "pdf" },
      { id: "gone", receipt_url: null, receipt_kind: "image" },
    ]);
  });

  it("asks the storage nothing when no row has a file, and passes its failure on", async () => {
    createSignedUrls.mockClear();
    expect(await withReceiptLinks(supabase, [{ id: "card", receipt_path: null }])).toEqual([{ id: "card", receipt_url: null, receipt_kind: "image" }]);
    expect(createSignedUrls).not.toHaveBeenCalled();
    createSignedUrls.mockResolvedValueOnce({ data: null, error: new Error("storage is down") });
    await expect(withReceiptLinks(supabase, [{ id: "one", receipt_path: "a/1.jpg" }])).rejects.toThrow("storage is down");
  });
});
