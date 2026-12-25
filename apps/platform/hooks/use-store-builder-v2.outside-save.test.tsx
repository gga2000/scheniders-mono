// The shop's draft can change under an open editor: the setup guide saves the
// shop's name and logo, another tab or device saves. Every whole-draft save and
// publish carries the revision the editor last saw; the server refuses an old
// one, and the editor merges what it missed into its copy and goes again, so
// its older copy never overwrites them (new-merchant test, 29 Nov).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { StoreConfigV2 } from "@scheniders/shared";
import { announceDraftFieldsSaved } from "@/lib/store-draft";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { useStoreBuilderV2 } from "./use-store-builder-v2";

// The shop as the server holds it: a revision that moves on every change.
const server: { live: StoreConfigV2; draft: StoreConfigV2 | null; rev: number } = {
  live: null as unknown as StoreConfigV2,
  draft: null,
  rev: 0,
};
// Every whole-draft save the server was sent, and every publish.
const saves: { config: StoreConfigV2; sentRev: number | undefined; accepted: boolean }[] = [];
const publishes: { config: StoreConfigV2; accepted: boolean }[] = [];
// Saves the server fails for a reason other than a stale revision.
let failSaves = 0;
// The refusal the next publish gets, when the plan does not open what it starts.
let refusePublish: string | null = null;

type RpcArgs = { p_config: StoreConfigV2; p_expected_sync_rev?: number };

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn(async (fn: string, args: RpcArgs) => {
      const stale = args.p_expected_sync_rev !== undefined && args.p_expected_sync_rev !== server.rev;
      if (fn === "save_store_config_v2_draft") {
        if (failSaves > 0) {
          failSaves -= 1;
          return { data: null, error: { code: "08006", message: "offline" } };
        }
        saves.push({ config: args.p_config, sentRev: args.p_expected_sync_rev, accepted: !stale });
        if (stale) return { data: { saved: false, rev: server.rev }, error: null };
        server.draft = args.p_config;
        server.rev += 1;
        return { data: { saved: true, rev: server.rev }, error: null };
      }
      // publish_store_config_v2
      if (refusePublish) return { data: null, error: { code: "P0001", message: refusePublish } };
      publishes.push({ config: args.p_config, accepted: !stale });
      if (stale) return { data: null, error: { code: "PT409", message: "draft_changed" } };
      server.live = args.p_config;
      server.draft = null;
      server.rev += 1;
      return { data: null, error: null };
    }),
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { store_config_v2: server.live, store_config_v2_draft: server.draft, store_config_sync_rev: server.rev },
              error: null,
            }),
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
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
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const NEW_NAME = "بيت الحقائب";
const LOGO = "https://cdn.example/logo.png";

// Another writer (the setup guide, another tab) changes the shop's draft.
function outsideWriterSetsName(): void {
  const base = server.draft ?? server.live;
  server.draft = {
    ...base,
    brand_kit: { identity: { ...identity(base), name: NEW_NAME, logo_url: LOGO } },
  } as unknown as StoreConfigV2;
  server.rev += 1;
}
const announceGuideSaved = () =>
  announceDraftFieldsSaved("t1", [
    { path: ["brand_kit", "identity", "name"], value: NEW_NAME },
    { path: ["brand_kit", "identity", "logo_url"], value: LOGO },
  ]);
const accepted = () => saves.filter((s) => s.accepted);

beforeEach(() => {
  server.live = config();
  server.draft = null;
  server.rev = 0;
  saves.length = 0;
  publishes.length = 0;
  failSaves = 0;
  refusePublish = null;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const render = (initialConfig = config()) =>
  renderHook(() =>
    useStoreBuilderV2({
      tenantId: "t1",
      slug: "s",
      initialConfig,
      hasPublished: true,
      initiallyDirty: false,
      initialSyncRev: 0,
    }),
  );
const editLocale = (result: { current: ReturnType<typeof useStoreBuilderV2> }) =>
  act(() => {
    result.current.setConfig((prev) => ({ ...prev, default_locale: "en" }) as StoreConfigV2, "structural");
  });

describe("an editor open while the draft changes elsewhere", () => {
  it("shows what the guide saved, adds no undo step and saves nothing itself", async () => {
    const { result, unmount } = render();
    outsideWriterSetsName();
    act(() => announceGuideSaved());
    await waitFor(() => expect(identity(result.current.config).name).toBe(NEW_NAME));
    expect(identity(result.current.config)).toEqual({ name: NEW_NAME, tagline: "kept", logo_url: LOGO });
    expect(result.current.can_undo).toBe(false);
    await wait(2600);
    expect(saves).toHaveLength(0);
    unmount();
  }, 10_000);

  it("a save from an older copy is refused, merged with what it missed, and sent again", async () => {
    const { result, unmount } = render();
    // The draft moves while the editor is open and it hears nothing (another device).
    outsideWriterSetsName();
    editLocale(result);
    await waitFor(() => expect(accepted()).toHaveLength(1), { timeout: 5000 });
    expect(saves[0]).toMatchObject({ accepted: false, sentRev: 0 });
    const written = server.draft as StoreConfigV2;
    expect(written.default_locale).toBe("en");
    expect(identity(written)).toEqual({ name: NEW_NAME, tagline: "kept", logo_url: LOGO });
    // The server can hold the retried save before the editor has drawn the merged copy.
    await waitFor(() => expect(identity(result.current.config).name).toBe(NEW_NAME));
    unmount();
  }, 12_000);

  it("a field the editor changed itself wins over the same field changed elsewhere", async () => {
    const { result, unmount } = render();
    outsideWriterSetsName();
    act(() => {
      result.current.setConfig(
        (prev) => ({ ...prev, brand_kit: { identity: { ...identity(prev), name: "mine" } } }) as unknown as StoreConfigV2,
        "structural",
      );
    });
    await waitFor(() => expect(accepted()).toHaveLength(1), { timeout: 5000 });
    const written = server.draft as StoreConfigV2;
    expect(identity(written).name).toBe("mine");
    expect(identity(written).logo_url).toBe(LOGO);
    unmount();
  }, 12_000);

  it("keeps what came in through undo and redo of an edit made before it", async () => {
    const { result, unmount } = render();
    editLocale(result);
    // Past the history debounce, so the edit is an undo step of its own.
    await wait(500);
    expect(result.current.can_undo).toBe(true);
    outsideWriterSetsName();
    act(() => announceGuideSaved());
    await waitFor(() => expect(identity(result.current.config).name).toBe(NEW_NAME));

    act(() => result.current.undo());
    expect(result.current.config.default_locale).toBe("ar");
    expect(identity(result.current.config).name).toBe(NEW_NAME);
    act(() => result.current.redo());
    expect(result.current.config.default_locale).toBe("en");
    expect(identity(result.current.config).name).toBe(NEW_NAME);
    unmount();
  }, 10_000);

  it("a save that fails for another reason is retried and still carries what came in meanwhile", async () => {
    const { result, unmount } = render();
    failSaves = 1;
    editLocale(result);
    // The first save fails; the retry is a few seconds away.
    await waitFor(() => expect(failSaves).toBe(0), { timeout: 5000 });
    outsideWriterSetsName();
    act(() => announceGuideSaved());
    // The edit's own autosave and the retry may both go; none may lose a field.
    await waitFor(() => expect(accepted().length).toBeGreaterThanOrEqual(1), { timeout: 10_000 });
    for (const save of accepted()) {
      expect(save.config.default_locale).toBe("en");
      expect(identity(save.config).name).toBe(NEW_NAME);
    }
    unmount();
  }, 16_000);

  it("a publish from an older copy is refused, merged with what it missed, and sent again", async () => {
    const { result, unmount } = render();
    outsideWriterSetsName();
    editLocale(result);
    let published = false;
    await act(async () => {
      published = await result.current.publish();
    });
    expect(published).toBe(true);
    expect(publishes.map((p) => p.accepted)).toEqual([false, true]);
    expect(server.live.default_locale).toBe("en");
    expect(identity(server.live).name).toBe(NEW_NAME);
    expect(server.draft).toBeNull();
    expect(result.current.has_unpublished_changes).toBe(false);
    unmount();
  }, 10_000);

  it("a save after a publish finds out where the shop is and loses nothing", async () => {
    const { result, unmount } = render();
    await act(async () => {
      await result.current.publish();
    });
    outsideWriterSetsName();
    editLocale(result);
    await waitFor(() => expect(accepted()).toHaveLength(1), { timeout: 5000 });
    const written = server.draft as StoreConfigV2;
    expect(written.default_locale).toBe("en");
    expect(identity(written).name).toBe(NEW_NAME);
    unmount();
  }, 12_000);

  it("a look chosen elsewhere comes in whole, and is not taken off by an edit of the old one", async () => {
    const dressed = (look: string, colour: string): StoreConfigV2 =>
      ({
        ...config(),
        template: { direction_id: look, version: 1 },
        pages: [{ page_id: "home", sections: [{ id: `${look}-hero` }] }],
        brand_kit: { identity: { name: "lm", tagline: "kept" }, colors: { primary: colour } },
        globals: { header: { id: `${look}-header` } },
      }) as unknown as StoreConfigV2;
    server.live = dressed("kids", "#111111");
    const { result, unmount } = render(server.live);
    server.draft = dressed("t2_volt", "#222222");
    server.rev += 1;
    act(() => {
      result.current.setConfig(
        (prev) => ({ ...prev, default_locale: "en", pages: [{ page_id: "home", sections: [] }] }) as StoreConfigV2,
        "structural",
      );
    });
    await waitFor(() => expect(accepted()).toHaveLength(1), { timeout: 5000 });
    expect(server.draft).toEqual({ ...dressed("t2_volt", "#222222"), default_locale: "en" });
    unmount();
  }, 12_000);

  it("ignores another store's announcement", async () => {
    const { result, unmount } = render();
    act(() => announceDraftFieldsSaved("t2", [{ path: ["brand_kit", "identity", "name"], value: "x" }]));
    await wait(50);
    expect(identity(result.current.config).name).toBe("lm");
    unmount();
  });

  it("a publish that starts a tool the plan does not open keeps the draft and opens the upgrade panel", async () => {
    refusePublish = "plan_locked_loyalty.referrals";
    const { result, unmount } = render();
    let published = true;
    await act(async () => {
      published = await result.current.publish();
    });
    expect(published).toBe(false);
    expect(result.current.publish_error).toBe("locked");
    expect(useUpgradeStore.getState().feature).toBe("loyalty.referrals");
    unmount();
  });
});

describe("the copy this browser kept of an unsaved draft", () => {
  const inLook = (look: string, name = "lm"): StoreConfigV2 =>
    ({ ...config(), template: { direction_id: look, version: 1 }, brand_kit: { identity: { name } } }) as unknown as StoreConfigV2;
  const offeredBack = (kept: { config: StoreConfigV2; sync_rev?: number }, now: StoreConfigV2, syncRev: number) => {
    localStorage.setItem("schn-builder-v2-t1", JSON.stringify({ saved_at: 1, rev: 0, ...kept }));
    const { result, unmount } = renderHook(() =>
      useStoreBuilderV2({ tenantId: "t1", slug: "s", initialConfig: now, hasPublished: true, initiallyDirty: false, initialSyncRev: syncRev }),
    );
    const offered = result.current.recoverable_backup !== null;
    unmount();
    localStorage.clear();
    return offered;
  };

  it("is offered back while the shop still wears its look", () => {
    expect(offeredBack({ config: inLook("kids", "Bag House"), sync_rev: 4 }, inLook("kids"), 6)).toBe(true);
  });

  it("goes once another look was put on the shop after it", () => {
    expect(offeredBack({ config: inLook("kids", "Bag House"), sync_rev: 4 }, inLook("t2_volt"), 6)).toBe(false);
    expect(offeredBack({ config: inLook("kids", "Bag House") }, inLook("t2_volt"), 6)).toBe(false);
  });

  it("stays when the look was changed in this editor and never reached the shop", () => {
    expect(offeredBack({ config: inLook("t2_volt"), sync_rev: 6 }, inLook("kids"), 6)).toBe(true);
  });
});
