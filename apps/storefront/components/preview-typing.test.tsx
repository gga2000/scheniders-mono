// Words typed on the page belong to the page once typing ends: what the editor
// sends afterwards (the same words, or the old ones after an undo) must show.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { PageConfig, RuntimeContext, SectionInstance } from "@scheniders/shared";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Text = Partial<Record<string, string>>;

// One section with one line of text, as every section draws its own.
vi.mock("@scheniders/sections", () => ({
  getSection: () => ({}),
  withDefaultSections: <P,>(page: P): P => page,
  withFindingSections: <P,>(page: P): P => page,
  withOfferPicture: <P,>(page: P): P => page,
  isAutoSection: () => false,
  pageRuntime: (runtime: RuntimeContext) => runtime,
  pageContexts: <C,>(sections: readonly SectionInstance[], _runtime: RuntimeContext, ctx: C): C[] => sections.map(() => ctx),
  pagePicks: () => [],
  RenderSection: ({ instance, runtime }: { instance: SectionInstance; runtime: RuntimeContext }) => {
    const title = instance.base.title_i18n as Text | undefined;
    return (
      <div data-section-id={instance.id} data-section-type={instance.type}>
        <h2 data-i18n-field="title_i18n">{title?.[runtime.locale] || "كلام القسم"}</h2>
      </div>
    );
  },
}));

import { SchneidersPreviewBridge } from "./schneiders-preview-bridge";
import { SchneidersPreviewLiveRenderer } from "./schneiders-preview-live-renderer";

const page = (title_i18n: Text): PageConfig => ({
  page_id: "home",
  sections: [{ id: "hero", type: "hero_image", enabled: true, base: { title_i18n } }],
});
const runtime: RuntimeContext = {
  page_id: "home",
  breakpoint: "mobile",
  locale: "ar",
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-12-25T00:00:00Z"),
};
const originalParent = window.parent;
const postMessage = vi.fn();
let root: Root;

const fromEditor = (data: Record<string, unknown>): void =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", { origin: "http://localhost:3000", data: { source: "schn-editor", ...data } }),
    );
  });
const line = (): HTMLElement => document.querySelector("h2") as HTMLElement;
const sentTypes = (): string[] => postMessage.mock.calls.map(([m]) => (m as { type: string }).type);

function type(words: string, end: "Enter" | "Escape"): void {
  act(() => {
    line().dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  fromEditor({
    type: "inline_edit_open",
    section_id: "hero",
    field_path: "title_i18n",
    locale: "ar",
    locales: ["ar"],
    values: { ar: line().textContent ?? "" },
    labels: { done: "Done", undo: "Undo" },
    scale: 1,
  });
  act(() => {
    line().textContent = words;
    line().dispatchEvent(new Event("input", { bubbles: true }));
    line().dispatchEvent(new KeyboardEvent("keydown", { key: end, bubbles: true }));
  });
}

beforeEach(() => {
  postMessage.mockClear();
  Object.defineProperty(window, "parent", { configurable: true, get: () => ({ postMessage }) as unknown as Window });
  vi.spyOn(document, "referrer", "get").mockReturnValue("http://localhost:3000/store/edit");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root.render(
      <>
        <SchneidersPreviewBridge />
        <SchneidersPreviewLiveRenderer
          initialPageConfig={page({ ar: "قديم" })}
          initialRuntime={runtime}
          productsUrl="/api/preview-products?tenant=shop&token=t"
          renderCtx={{ tenant: {} as never, products: [], categories: [] }}
        />
      </>,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  Object.defineProperty(window, "parent", { configurable: true, get: () => originalParent });
  vi.restoreAllMocks();
});

describe("words typed on the page", () => {
  it("stay when typing ends, and give way to what the editor says next, an undo included", () => {
    type("جديد", "Enter");
    expect(line().textContent).toBe("جديد");
    expect(sentTypes().slice(-2)).toEqual(["inline_edit_commit", "inline_edit_end"]);

    fromEditor({ type: "page_config_update", payload: page({ ar: "جديد" }) });
    expect(line().textContent).toBe("جديد");
    fromEditor({ type: "page_config_update", payload: page({ ar: "قديم" }) });
    expect(line().textContent).toBe("قديم");
  });

  it("an emptied line shows the section's own words", () => {
    type("", "Enter");
    expect(line().textContent).toBe("كلام القسم");
    fromEditor({ type: "page_config_update", payload: page({ ar: "قديم" }) });
    expect(line().textContent).toBe("قديم");
  });

  it("are gone after Escape, and the line still follows the editor", () => {
    type("مسودة", "Escape");
    expect(line().textContent).toBe("قديم");
    fromEditor({ type: "page_config_update", payload: page({ ar: "غيره" }) });
    expect(line().textContent).toBe("غيره");
  });
});
