// The setup guide saves the shop's name and logo straight into the draft. An
// editor open at the same time must take them in, or its next save or
// publish writes its older copy over them (new-merchant test, 29 Nov).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { StoreConfigV2 } from "@scheniders/shared";
import { announceDraftFieldsSaved } from "@/lib/store-draft";
import { useStoreBuilderV2 } from "./use-store-builder-v2";

const update = vi.fn();
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    from: () => ({
      update: (row: unknown) => {
        update(row);
        return { eq: () => Promise.resolve({ error: null }) };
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

beforeEach(() => {
  update.mockClear();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200 }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const render = () =>
  renderHook(() =>
    useStoreBuilderV2({ tenantId: "t1", slug: "s", initialConfig: config(), hasPublished: true, initiallyDirty: false }),
  );

const guideSaves = () =>
  announceDraftFieldsSaved("t1", [
    { path: ["brand_kit", "identity", "name"], value: "بيت الحقائب" },
    { path: ["brand_kit", "identity", "logo_url"], value: "https://cdn.example/logo.png" },
  ]);

describe("builder takes in draft fields saved outside it", () => {
  it("shows them and owes no save for them", async () => {
    const { result, unmount } = render();
    act(() => guideSaves());
    await waitFor(() => expect(identity(result.current.config).name).toBe("بيت الحقائب"));
    expect(identity(result.current.config)).toEqual({ name: "بيت الحقائب", tagline: "kept", logo_url: "https://cdn.example/logo.png" });
    await new Promise((r) => setTimeout(r, 2600));
    expect(update).not.toHaveBeenCalled();
    unmount();
  });

  it("saves them along with an edit made before they came, and an undo keeps them", async () => {
    const { result, unmount } = render();
    act(() => {
      result.current.setConfig((prev) => ({ ...prev, default_locale: "en" }) as StoreConfigV2, "structural");
    });
    act(() => guideSaves());
    await waitFor(() => expect(identity(result.current.config).name).toBe("بيت الحقائب"));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1), { timeout: 4000 });
    const saved = update.mock.calls[0]?.[0] as { store_config_v2_draft: StoreConfigV2 };
    expect(saved.store_config_v2_draft.default_locale).toBe("en");
    expect(identity(saved.store_config_v2_draft).name).toBe("بيت الحقائب");

    act(() => result.current.undo());
    expect(result.current.config.default_locale).toBe("ar");
    expect(identity(result.current.config).name).toBe("بيت الحقائب");
    unmount();
  });

  it("ignores another store's announcement", async () => {
    const { result, unmount } = render();
    act(() => announceDraftFieldsSaved("t2", [{ path: ["brand_kit", "identity", "name"], value: "x" }]));
    await new Promise((r) => setTimeout(r, 50));
    expect(identity(result.current.config).name).toBe("lm");
    unmount();
  });
});
