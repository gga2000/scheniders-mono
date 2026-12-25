// Words typed on the page are saved one field at a time (patchField), beside
// whole-draft saves, undo, publish and revert. Whatever the order and however
// slow each write is, the shop's draft must end as the editor shows it.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { setAtPath, type StoreConfigV2 } from "@scheniders/shared";
import { useStoreBuilderV2 } from "./use-store-builder-v2";

// The shop as the server holds it, and every write in the order it landed.
const server: { live: StoreConfigV2; draft: StoreConfigV2 | null; rev: number; log: string[] } = {
  live: null as unknown as StoreConfigV2,
  draft: null,
  rev: 0,
  log: [],
};
// How long each kind of write takes to land, and which field writes fail.
const slow = { field: 0, save: 0, publish: 0 };
let failFields = 0;
const after = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
function landed(what: string, draft: StoreConfigV2 | null): number {
  server.draft = draft;
  server.log.push(what);
  return ++server.rev;
}

vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: async (fn: string, args: { p_config: StoreConfigV2; p_expected_sync_rev?: number }) => {
      const publish = fn === "publish_store_config_v2";
      await after(publish ? slow.publish : slow.save);
      if (args.p_expected_sync_rev !== undefined && args.p_expected_sync_rev !== server.rev) {
        return publish
          ? { data: null, error: { code: "PT409", message: "draft_changed" } }
          : { data: { saved: false, rev: server.rev }, error: null };
      }
      if (!publish) return { data: { saved: true, rev: landed("save", args.p_config) }, error: null };
      server.live = args.p_config;
      landed("publish", null);
      return { data: null, error: null };
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { store_config_v2: server.live, store_config_v2_draft: server.draft, store_config_sync_rev: server.rev },
            error: null,
          }),
        }),
      }),
      update: () => ({
        eq: async () => {
          landed("revert", null);
          return { error: null };
        },
      }),
    }),
  },
}));

const TITLE = ["pages", 0, "sections", 0, "base", "title_i18n"];
const withTitle = (ar: string): StoreConfigV2 =>
  ({
    schema_version: 2,
    default_locale: "ar",
    enabled_locales: ["ar"],
    pages: [{ page_id: "home", sections: [{ id: "h", type: "hero_image", enabled: true, base: { title_i18n: { ar } } }] }],
    custom_pages: [{ id: "c", slug: "about", sections: [] }],
  }) as unknown as StoreConfigV2;
const title = (cfg: StoreConfigV2 | null) => cfg?.pages[0].sections[0].base.title_i18n;

function open() {
  const { result, unmount } = renderHook(() =>
    useStoreBuilderV2({
      tenantId: "t1",
      slug: "s",
      initialConfig: withTitle("قديم"),
      hasPublished: true,
      initiallyDirty: false,
      initialSyncRev: 0,
    }),
  );
  return {
    now: () => result.current,
    unmount,
    type: (ar: string) => act(() => result.current.patchField(TITLE, { ar })),
    // Any other edit: it goes out with the whole draft.
    edit: (enabled_locales: string[]) => (prev: StoreConfigV2) => ({ ...prev, enabled_locales }) as StoreConfigV2,
  };
}
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** What a reload of the editor would show. */
const stored = () => server.draft ?? server.live;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(server, { live: withTitle("قديم"), draft: null, rev: 0, log: [] });
  Object.assign(slow, { field: 0, save: 0, publish: 0 });
  failFields = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      const { path, value } = JSON.parse(init.body) as { path: (string | number)[]; value: unknown };
      await after(slow.field);
      if (failFields > 0) {
        failFields -= 1;
        return { ok: false, status: 500, json: async () => ({}) };
      }
      const rev = landed(`field ${JSON.stringify(value)}`, setAtPath(stored(), path, value));
      return { ok: true, status: 200, json: async () => ({ ok: true, rev }) };
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a field written on its own", () => {
  it("lands alone, says it is saved, and lets the page be closed", async () => {
    const editor = open();
    slow.field = 300;
    editor.type("جديد");
    expect(editor.now().save_state).toBe("saving");
    await pass(300);
    expect(editor.now().save_state).toBe("saved");
    expect(editor.now().last_saved_at).not.toBeNull();
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
    await pass(10_000);
    expect(server.log).toEqual(['field {"ar":"جديد"}']);
    expect(stored()).toEqual(editor.now().config);
  });

  it("waits for the one before it, so older words never land last", async () => {
    const editor = open();
    slow.field = 1000;
    editor.type("أول");
    await pass(100);
    slow.field = 10;
    editor.type("ثاني");
    await pass(3000);
    expect(server.log).toEqual(['field {"ar":"أول"}', 'field {"ar":"ثاني"}']);
    expect(title(stored())).toEqual({ ar: "ثاني" });
  });

  it.each([50, 5000])("an undo is saved too, with the field landing after %d ms", async (ms) => {
    const editor = open();
    slow.field = ms;
    editor.type("جديد");
    await pass(500);
    act(() => editor.now().undo());
    await pass(12_000);
    expect(title(editor.now().config)).toEqual({ ar: "قديم" });
    expect(title(stored())).toEqual({ ar: "قديم" });
  });

  it("does not swallow another edit made in the same moment", async () => {
    const editor = open();
    act(() => {
      editor.now().setConfig(editor.edit(["ar", "en"]), "languages");
      editor.now().patchField(TITLE, { ar: "جديد" });
    });
    await pass(5000);
    expect(stored()).toEqual(editor.now().config);
    expect(stored().enabled_locales).toEqual(["ar", "en"]);
    expect(title(stored())).toEqual({ ar: "جديد" });
  });

  it("goes with the next whole save when one is already on its way", async () => {
    const editor = open();
    slow.save = 1000;
    act(() => editor.now().setConfig(editor.edit(["ar", "en"]), "languages"));
    await pass(2500);
    editor.type("جديد");
    await pass(10_000);
    expect(server.log).toEqual(["save", "save"]);
    expect(stored()).toEqual(editor.now().config);
  });

  it("is saved with the whole draft when it does not land, or lies on a page of the shop's own", async () => {
    const editor = open();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    failFields = 1;
    editor.type("جديد");
    await pass(5000);
    expect(server.log).toEqual(["save"]);
    expect(stored()).toEqual(editor.now().config);

    act(() => editor.now().patchField(["custom_pages", 0, "title"], "حولنا"));
    await pass(5000);
    expect(server.log).toEqual(["save", "save"]);
    expect(stored()).toEqual(editor.now().config);
  });
});

describe("a field written around a publish or a revert", () => {
  it("lands before the publish that carries it", async () => {
    const editor = open();
    slow.field = 1000;
    editor.type("جديد");
    let live: boolean | undefined;
    act(() => void editor.now().publish().then((ok) => (live = ok)));
    await pass(5000);
    expect(live).toBe(true);
    expect(server.log).toEqual(['field {"ar":"جديد"}', "publish"]);
    expect(title(server.live)).toEqual({ ar: "جديد" });
    expect(server.draft).toBeNull();
    expect(editor.now().has_unpublished_changes).toBe(false);
  });

  it("typed while a publish is on its way, stays to be published", async () => {
    const editor = open();
    editor.type("أول");
    await pass(100);
    slow.publish = 1000;
    act(() => void editor.now().publish());
    await pass(500);
    editor.type("ثاني");
    await pass(5000);
    expect(server.log).toEqual(['field {"ar":"أول"}', "publish", 'field {"ar":"ثاني"}']);
    expect(title(server.live)).toEqual({ ar: "أول" });
    expect(title(server.draft)).toEqual({ ar: "ثاني" });
    expect(editor.now().has_unpublished_changes).toBe(true);
    // Taking it back afterwards is saved like any other undo.
    act(() => editor.now().undo());
    await pass(5000);
    expect(title(stored())).toEqual({ ar: "أول" });
  });

  it("an edit is still saved when the publish that stood in for its save fails", async () => {
    const editor = open();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    act(() => editor.now().setConfig(editor.edit(["ar", "en"]), "languages"));
    // Another writer keeps moving the draft, so the publish gives up.
    const keepsMoving = setInterval(() => (server.rev += 1), 1);
    slow.publish = 5;
    let live: boolean | undefined;
    act(() => void editor.now().publish().then((ok) => (live = ok)));
    await pass(200);
    clearInterval(keepsMoving);
    expect(live).toBe(false);
    await pass(5000);
    expect(server.log.at(-1)).toBe("save");
    expect(stored().enabled_locales).toEqual(["ar", "en"]);
  });

  it("is gone with the draft it was for", async () => {
    const editor = open();
    slow.field = 1000;
    editor.type("جديد");
    act(() => void editor.now().revert_to_published());
    await pass(5000);
    expect(server.log).toEqual(['field {"ar":"جديد"}', "revert"]);
    expect(server.draft).toBeNull();
    expect(title(editor.now().config)).toEqual({ ar: "قديم" });
  });
});
