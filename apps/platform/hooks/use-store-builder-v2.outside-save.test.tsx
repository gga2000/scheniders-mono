// The setup guide saves the shop's name and logo straight into the draft. An
// editor open at the same time must take them in, or its next save or
// publish writes its older copy over them (new-merchant test, 29 Nov).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { StoreConfigV2 } from "@scheniders/shared";
import { announceDraftFieldsSaved } from "@/lib/store-draft";
import { useStoreBuilderV2 } from "./use-store-builder-v2";

const update = vi.fn();
// Saves to refuse before the next one goes through.
let refuseSaves = 0;
// The publish RPC answers when the test says so.
let answerPublish: () => void = () => {};
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn(
      () =>
        new Promise((resolve) => {
          answerPublish = () => resolve({ data: null, error: null });
        }),
    ),
    from: () => ({
      update: (row: unknown) => {
        update(row);
        const refused = refuseSaves > 0;
        if (refused) refuseSaves -= 1;
        return { eq: () => Promise.resolve({ error: refused ? { message: "offline" } : null }) };
      },
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
      }),
    }),
  },
}));

const config = (): StoreConfigV2 =>
  ({
    schema_version: 2,
    default_locale: "ar",
    enabled_locales: ["ar"],
    pages: [{ page_id: "home", sections: [] }],
    brand_kit: { identity: { name: "lm", tagline: "kept" } },
  }) as unknown as StoreConfigV2;

const identity = (cfg: StoreConfigV2) => (cfg as unknown as { brand_kit: { identity: Record<string, unknown> } }).brand_kit.identity;
const savedDraft = (call: number) => (update.mock.calls[call]?.[0] as { store_config_v2_draft: StoreConfigV2 }).store_config_v2_draft;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  update.mockClear();
  refuseSaves = 0;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200 }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const render = () =>
  renderHook(() =>
    useStoreBuilderV2({ tenantId: "t1", slug: "s", initialConfig: config(), hasPublished: true, initiallyDirty: false }),
  );

const NEW_NAME = "بيت الحقائب";
const guideSaves = () =>
  announceDraftFieldsSaved("t1", [
    { path: ["brand_kit", "identity", "name"], value: NEW_NAME },
    { path: ["brand_kit", "identity", "logo_url"], value: "https://cdn.example/logo.png" },
  ]);
const editLocale = (result: { current: ReturnType<typeof useStoreBuilderV2> }) =>
  act(() => {
    result.current.setConfig((prev) => ({ ...prev, default_locale: "en" }) as StoreConfigV2, "structural");
  });

describe("builder takes in draft fields saved outside it", () => {
  it("shows them, adds no undo step, and saves the merged copy once", async () => {
    const { result, unmount } = render();
    act(() => guideSaves());
    await waitFor(() => expect(identity(result.current.config).name).toBe(NEW_NAME));
    expect(identity(result.current.config)).toEqual({ name: NEW_NAME, tagline: "kept", logo_url: "https://cdn.example/logo.png" });
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(identity(savedDraft(0))).toEqual({ name: NEW_NAME, tagline: "kept", logo_url: "https://cdn.example/logo.png" });
    expect(result.current.can_undo).toBe(false);
    await wait(2600);
    expect(update).toHaveBeenCalledTimes(1);
    unmount();
  }, 10_000);

  it("writes them again over an editor save that landed just before (between two of the guide's saves)", async () => {
    const { result, unmount } = render();
    editLocale(result);
    // The editor's own save lands with the old name...
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(identity(savedDraft(0)).name).toBe("lm");
    // ...after the guide's save, which is announced only now.
    act(() => guideSaves());
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(identity(savedDraft(1)).name).toBe(NEW_NAME);
    expect(savedDraft(1).default_locale).toBe("en");
    unmount();
  }, 12_000);

  it("keeps them through undo and redo of an edit made before they came", async () => {
    const { result, unmount } = render();
    editLocale(result);
    // Past the history debounce, so the edit is an undo step of its own.
    await wait(500);
    expect(result.current.can_undo).toBe(true);
    act(() => guideSaves());
    await waitFor(() => expect(identity(result.current.config).name).toBe(NEW_NAME));

    act(() => result.current.undo());
    expect(result.current.config.default_locale).toBe("ar");
    expect(identity(result.current.config).name).toBe(NEW_NAME);
    act(() => result.current.redo());
    expect(result.current.config.default_locale).toBe("en");
    expect(identity(result.current.config).name).toBe(NEW_NAME);
    await waitFor(() => expect(update).toHaveBeenCalled(), { timeout: 4000 });
    expect(identity(savedDraft(update.mock.calls.length - 1)).name).toBe(NEW_NAME);
    unmount();
  }, 10_000);

  it("left with a failed save, the retry carries fields saved after it was left", async () => {
    const { result, unmount } = render();
    editLocale(result);
    refuseSaves = 1;
    // Leaving saves at once; that save is refused and retried 2 s later.
    unmount();
    expect(update).toHaveBeenCalledTimes(1);
    expect(identity(savedDraft(0)).name).toBe("lm");
    guideSaves();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(identity(savedDraft(1)).name).toBe(NEW_NAME);
    expect(savedDraft(1).default_locale).toBe("en");
  }, 10_000);

  it("a field that comes in while a publish runs stays owed: saved after it, and Publish stays on", async () => {
    const { result, unmount } = render();
    let published: Promise<boolean> = Promise.resolve(false);
    act(() => {
      published = result.current.publish();
    });
    act(() => guideSaves());
    await waitFor(() => expect(identity(result.current.config).name).toBe(NEW_NAME));
    await act(async () => {
      answerPublish();
      expect(await published).toBe(true);
    });
    expect(result.current.has_unpublished_changes).toBe(true);
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(identity(savedDraft(0)).name).toBe(NEW_NAME);
    unmount();
  }, 10_000);

  it("ignores another store's announcement", async () => {
    const { result, unmount } = render();
    act(() => announceDraftFieldsSaved("t2", [{ path: ["brand_kit", "identity", "name"], value: "x" }]));
    await wait(50);
    expect(identity(result.current.config).name).toBe("lm");
    unmount();
  });
});
