// =====================================================================
// SchneidersPreviewBridge — DOM behavior tests
// =====================================================================
// Mounts the bridge inside jsdom, fakes `window.parent` with a spy on
// `postMessage`, and asserts every outbound + inbound message path.
// =====================================================================

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

// Required by React 19+ to allow `act()` inside non-RTL test harnesses.
// Must be set BEFORE importing the component under test or any react-dom code.
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { SchneidersPreviewBridge } from "./schneiders-preview-bridge";

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers                                                              */
/* ─────────────────────────────────────────────────────────────────── */

let parentPostMessage: ReturnType<typeof vi.fn>;
let container: HTMLDivElement;
let root: Root;
let originalParent: Window;

function mountBridge(): void {
  act(() => {
    root.render(<SchneidersPreviewBridge />);
  });
}

function unmountBridge(): void {
  act(() => {
    root.unmount();
  });
}

function makeSection(id: string, type = "hero_image"): HTMLDivElement {
  const section = document.createElement("div");
  section.setAttribute("data-section-id", id);
  section.setAttribute("data-section-type", type);
  // jsdom doesn't lay anything out, so getBoundingClientRect returns
  // zeros — that's fine for our `.toJSON()` assertion, we just need
  // the call to succeed.
  document.body.appendChild(section);
  return section;
}

beforeEach(() => {
  // Pretend we're in an iframe by swapping `window.parent` for a stub
  // whose `postMessage` we can spy on. jsdom defaults to
  // `window.parent === window`, which the bridge treats as "not in an
  // iframe" and bails out of all setup — so we MUST stub before mount.
  originalParent = window.parent;
  parentPostMessage = vi.fn();
  Object.defineProperty(window, "parent", {
    configurable: true,
    get: () => ({ postMessage: parentPostMessage } as unknown as Window),
  });

  // The bridge posts only to a trusted embedder, named by the referrer.
  vi.spyOn(document, "referrer", "get").mockReturnValue(
    "http://localhost:3000/store/edit",
  );

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  // Tear down DOM + spies + parent stub between tests so each one starts
  // from the same clean slate.
  try {
    unmountBridge();
  } catch {
    /* not mounted */
  }
  document.body.innerHTML = "";
  Object.defineProperty(window, "parent", {
    configurable: true,
    get: () => originalParent,
  });
  vi.restoreAllMocks();
});

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                                */
/* ─────────────────────────────────────────────────────────────────── */

describe("SchneidersPreviewBridge", () => {
  it("posts a `ready` message on mount", () => {
    mountBridge();
    const readyCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "ready",
    );
    expect(readyCall).toBeTruthy();
    expect(readyCall?.[0]).toMatchObject({
      source: "schn-preview",
      type: "ready",
    });
    expect(typeof readyCall?.[0].url).toBe("string");
  });

  it("posts to the trusted editor's origin, never to *", () => {
    mountBridge();
    const readyCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "ready",
    );
    expect(readyCall?.[1]).toBe("http://localhost:3000");
  });

  it("posts nothing when embedded by an untrusted site (EC25)", () => {
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://evil.example.com/");
    mountBridge();
    expect(parentPostMessage).not.toHaveBeenCalled();
  });

  it("forwards section_clicked with the section id when a section is clicked", () => {
    mountBridge();
    const section = makeSection("sec-123", "hero_image");
    parentPostMessage.mockClear();

    section.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );

    const clickCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "section_clicked",
    );
    expect(clickCall?.[0]).toMatchObject({
      source: "schn-preview",
      type: "section_clicked",
      section_id: "sec-123",
      section_type: "hero_image",
      unfilled: false,
    });
  });

  it("says so when the section clicked is still empty", () => {
    mountBridge();
    const section = makeSection("sec-123", "founder_note");
    section.innerHTML = "<div data-unfilled><span>Still empty</span></div>";
    parentPostMessage.mockClear();

    section.querySelector("span")?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

    const clickCall = parentPostMessage.mock.calls.find(([msg]) => msg?.type === "section_clicked");
    expect(clickCall?.[0]).toMatchObject({ section_id: "sec-123", unfilled: true });
  });

  it("forwards scroll y on window scroll", () => {
    mountBridge();
    parentPostMessage.mockClear();

    // jsdom doesn't fire scroll automatically; dispatch manually.
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 42,
    });
    window.dispatchEvent(new Event("scroll"));

    const scrollCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "scrolled",
    );
    expect(scrollCall?.[0]).toMatchObject({
      source: "schn-preview",
      type: "scrolled",
      y: 42,
    });
  });

  it("calls scrollIntoView on inbound `scroll_to_section`", () => {
    mountBridge();
    const section = makeSection("target-section");
    const spy = vi.fn();
    section.scrollIntoView = spy as unknown as typeof section.scrollIntoView;

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: {
          source: "schn-editor",
          type: "scroll_to_section",
          section_id: "target-section",
        },
      }),
    );

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "center",
    });
  });

  it("opens a section taller than the screen on its start, under the pinned header", () => {
    mountBridge();
    const header = makeSection("header");
    header.dataset.sectionChrome = "true";
    header.getBoundingClientRect = () => new DOMRect(0, 0, 390, 64);
    const section = makeSection("long-section");
    section.getBoundingClientRect = () => new DOMRect(0, 900, 390, window.innerHeight * 3);
    const middle = vi.fn();
    section.scrollIntoView = middle as unknown as typeof section.scrollIntoView;
    const by = vi.spyOn(window, "scrollBy").mockImplementation(() => {});

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: { source: "schn-editor", type: "scroll_to_section", section_id: "long-section" },
      }),
    );

    expect(by).toHaveBeenCalledWith({ top: 900 - 64, behavior: "smooth" });
    expect(middle).not.toHaveBeenCalled();
    by.mockRestore();
  });

  it("goes to a section that is drawn a moment after it is asked for", () => {
    vi.useFakeTimers();
    try {
      mountBridge();
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "http://localhost:3000",
          data: { source: "schn-editor", type: "scroll_to_section", section_id: "just-added" },
        }),
      );
      vi.advanceTimersByTime(300);
      const section = makeSection("just-added");
      const spy = vi.fn();
      section.scrollIntoView = spy as unknown as typeof section.scrollIntoView;
      vi.advanceTimersByTime(100);
      expect(spy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(5000);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("responds with `rect_update` to inbound `request_rect`", () => {
    mountBridge();
    makeSection("rect-target");
    parentPostMessage.mockClear();

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: {
          source: "schn-editor",
          type: "request_rect",
          section_id: "rect-target",
        },
      }),
    );

    const rectCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "rect_update",
    );
    expect(rectCall?.[0]).toMatchObject({
      source: "schn-preview",
      type: "rect_update",
      section_id: "rect-target",
    });
    expect(rectCall?.[0].rect).not.toBeNull();
  });

  it("responds with null rect when `request_rect` targets a missing section", () => {
    mountBridge();
    parentPostMessage.mockClear();

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: {
          source: "schn-editor",
          type: "request_rect",
          section_id: "does-not-exist",
        },
      }),
    );

    const rectCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "rect_update",
    );
    expect(rectCall?.[0]).toMatchObject({
      source: "schn-preview",
      type: "rect_update",
      section_id: "does-not-exist",
      rect: null,
    });
  });

  it("responds with `pong` to inbound `ping`", () => {
    mountBridge();
    parentPostMessage.mockClear();

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: { source: "schn-editor", type: "ping" },
      }),
    );

    const pongCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "pong",
    );
    expect(pongCall?.[0]).toMatchObject({
      source: "schn-preview",
      type: "pong",
    });
  });

  it("ignores inbound messages from an untrusted origin (EC25)", () => {
    mountBridge();
    const section = makeSection("guarded-section");
    const spy = vi.fn();
    section.scrollIntoView = spy as unknown as typeof section.scrollIntoView;

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "https://evil.example.com",
        data: {
          source: "schn-editor",
          type: "scroll_to_section",
          section_id: "guarded-section",
        },
      }),
    );

    expect(spy).not.toHaveBeenCalled();
  });

  it("does nothing when a click happens outside any section", () => {
    mountBridge();
    const outsider = document.createElement("button");
    document.body.appendChild(outsider);
    parentPostMessage.mockClear();

    outsider.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );

    const clickCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "section_clicked",
    );
    expect(clickCall).toBeUndefined();
  });

  it("does NOT call preventDefault on ctrl/cmd click (lets user open links)", () => {
    mountBridge();
    const section = makeSection("sec-ctrl");
    const link = document.createElement("a");
    link.href = "https://example.com";
    section.appendChild(link);

    const evt = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      metaKey: true,
    });
    link.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(false);
    // But it still forwards the section_clicked so the editor knows.
    const clickCall = parentPostMessage.mock.calls.find(
      ([msg]) => msg?.type === "section_clicked",
    );
    expect(clickCall).toBeTruthy();
  });

  it("opens a cmd-clicked store link on the real store page through draft view", () => {
    window.history.replaceState(null, "", "/_preview/shop-a/home?token=tok1");
    document.body.setAttribute("data-tenant-slug", "shop-a");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mountBridge();
    const section = makeSection("sec-store-link");
    const link = document.createElement("a");
    link.setAttribute("href", "/_preview/shop-a/categories/work");
    section.appendChild(link);

    const evt = new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true });
    link.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    const opened = String(open.mock.calls[0]?.[0]);
    const q = new URLSearchParams(opened.split("?")[1]);
    expect(opened.startsWith("/api/draft-view?")).toBe(true);
    expect(q.get("to")).toBe("/categories/work");
    expect(q.get("token")).toBe("tok1");
    document.body.removeAttribute("data-tenant-slug");
    window.history.replaceState(null, "", "/");
  });

  it("keeps a plain click on a store link outside any section on the editor page", () => {
    window.history.replaceState(null, "", "/_preview/shop-a/home?token=tok1");
    document.body.setAttribute("data-tenant-slug", "shop-a");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mountBridge();
    const link = document.createElement("a");
    link.setAttribute("href", "/_preview/shop-a/products/envoy");
    document.body.appendChild(link);

    const evt = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(true);
    expect(open).not.toHaveBeenCalled();
    document.body.removeAttribute("data-tenant-slug");
    window.history.replaceState(null, "", "/");
  });

  it("DOES call preventDefault on regular click", () => {
    mountBridge();
    const section = makeSection("sec-normal");
    const link = document.createElement("a");
    link.href = "https://example.com";
    section.appendChild(link);

    const evt = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(evt);

    expect(evt.defaultPrevented).toBe(true);
  });

  /* ───── Selection sync + inline edit (BUG1 affordance parity) ───── */

  function selectSection(id: string | null): void {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: {
          source: "schn-editor",
          type: "set_selected_section",
          section_id: id,
        },
      }),
    );
  }

  function makeField(section: HTMLElement, field: string, text: string): HTMLElement {
    const el = document.createElement("h2");
    el.setAttribute("data-i18n-field", field);
    el.textContent = text;
    section.appendChild(el);
    return el;
  }

  it("toggles data-selected-section on set_selected_section", () => {
    mountBridge();
    const section = makeSection("sel-1");
    selectSection("sel-1");
    expect(section.getAttribute("data-selected-section")).toBe("true");
    selectSection(null);
    expect(section.hasAttribute("data-selected-section")).toBe(false);
  });

  function openLine(section_id: string, values: Record<string, string>, scale = 1): void {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: {
          source: "schn-editor",
          type: "inline_edit_open",
          section_id,
          field_path: "headline.title",
          locale: "ar",
          locales: ["ar", "en"],
          values,
          labels: { done: "Done", undo: "Undo" },
          scale,
        },
      }),
    );
  }
  const tapOn = (el: HTMLElement): boolean =>
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  function typeIn(el: HTMLElement, text: string): void {
    el.textContent = text;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function barButton(which: string): HTMLButtonElement {
    const button = document.querySelector<HTMLButtonElement>(`[data-inline-bar] ${which}`);
    if (!button) throw new Error(`no ${which} on the bar`);
    return button;
  }
  const posted = (type: string): unknown[] =>
    parentPostMessage.mock.calls.map(([m]) => m).filter((m) => m?.type === type);

  it("a tap on a line, in any section, names the line and still selects its section", () => {
    mountBridge();
    const field = makeField(makeSection("tap-sec"), "headline.title", "قديم");
    parentPostMessage.mockClear();
    tapOn(field);

    expect(posted("text_tapped")).toEqual([
      {
        source: "schn-preview",
        type: "text_tapped",
        section_id: "tap-sec",
        field_path: "headline.title",
        typable: true,
      },
    ]);
    expect(posted("section_clicked")).toHaveLength(1);
    // Nothing opens until the editor says the line can be typed.
    expect(field.hasAttribute("contenteditable")).toBe(false);
  });

  it("a mark that names no field is no line to type on: the tap only selects the section", () => {
    mountBridge();
    const section = makeSection("bare-sec");
    parentPostMessage.mockClear();
    tapOn(makeField(section, "true", "اسم المنتج"));
    tapOn(makeField(section, "", "3"));
    expect(posted("text_tapped")).toHaveLength(0);
    expect(posted("section_clicked")).toHaveLength(2);
  });

  it("types on the line once the editor sends its texts, and commits on Enter with the language", () => {
    mountBridge();
    const field = makeField(makeSection("commit-sec"), "headline.title", "قديم");
    tapOn(field);
    openLine("commit-sec", { ar: "قديم", en: "Old" });
    expect(field.hasAttribute("contenteditable")).toBe(true);
    expect(posted("inline_edit_begin")).toHaveLength(1);

    typeIn(field, "جديد");
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    expect(posted("inline_edit_typing")).toHaveLength(1);
    expect(posted("inline_edit_commit")).toEqual([
      expect.objectContaining({ section_id: "commit-sec", field_path: "headline.title", values: { ar: "جديد" } }),
    ]);
    expect(posted("inline_edit_end")).toEqual([expect.objectContaining({ reverted: false })]);
    expect(field.hasAttribute("contenteditable")).toBe(false);
    expect(document.querySelector("[data-inline-bar]")).toBeNull();
  });

  it("each message says every language changed since the line opened", () => {
    mountBridge();
    const field = makeField(makeSection("lang-sec"), "headline.title", "قديم");
    tapOn(field);
    openLine("lang-sec", { ar: "قديم", en: "Old" });
    typeIn(field, "جديد");

    barButton('[data-locale="en"]').click();
    expect(field.textContent).toBe("Old");
    typeIn(field, "New");
    barButton('[data-act="done"]').click();

    expect(posted("inline_edit_commit").map((m) => (m as { values: object }).values)).toEqual([
      { ar: "جديد" },
      { ar: "جديد", en: "New" },
    ]);
  });

  it("starts from the words the page shows when nobody wrote the line, and empty when only another language has it", () => {
    mountBridge();
    const own = makeField(makeSection("own-sec"), "headline.title", "تسوّق الآن");
    tapOn(own);
    openLine("own-sec", {});
    expect(own.textContent).toBe("تسوّق الآن");
    // Typed, then put back: the line is unwritten again, not a copy of the section's own words.
    typeIn(own, "اطلب");
    barButton('[data-act="undo"]').click();
    expect(own.textContent).toBe("تسوّق الآن");
    barButton('[data-act="done"]').click();
    expect(posted("inline_edit_commit").at(-1)).toMatchObject({ values: { ar: "" } });

    const other = makeField(makeSection("other-sec"), "headline.title", "Shop now");
    tapOn(other);
    openLine("other-sec", { en: "Shop now" });
    expect(other.textContent).toBe("");
    barButton('[data-act="done"]').click();
    expect(other.textContent).toBe("Shop now");
  });

  it("puts the line back on Escape, tells the editor so, and never of words it was not sent", () => {
    mountBridge();
    const field = makeField(makeSection("revert-sec"), "headline.title", "قديم");
    tapOn(field);
    openLine("revert-sec", { ar: "قديم" });
    typeIn(field, "مسودة");
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(field.textContent).toBe("قديم");
    expect(posted("inline_edit_commit")).toHaveLength(0);
    expect(posted("inline_edit_end")).toEqual([expect.objectContaining({ reverted: true })]);
  });

  it("a click on the line being typed on moves its caret and presses nothing", () => {
    mountBridge();
    const button = document.createElement("button");
    const pressed = vi.fn();
    button.addEventListener("click", pressed);
    makeSection("btn-sec").appendChild(button);
    const field = makeField(button, "headline.title", "أضف للسلة");
    tapOn(field);
    openLine("btn-sec", { ar: "أضف للسلة" });
    parentPostMessage.mockClear();
    pressed.mockClear();

    expect(tapOn(field)).toBe(false);
    expect(pressed).not.toHaveBeenCalled();
    expect(posted("section_clicked")).toHaveLength(0);
    expect(field.hasAttribute("contenteditable")).toBe(true);

    // The space bar presses a button: here it is a space.
    const typed = vi.fn();
    document.execCommand = typed as unknown as typeof document.execCommand;
    const space = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    field.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(true);
    expect(typed).toHaveBeenCalledWith("insertText", false, " ");
  });

  it("the bar keeps its size where the editor draws the page smaller", () => {
    mountBridge();
    const field = makeField(makeSection("zoom-sec"), "headline.title", "قديم");
    tapOn(field);
    openLine("zoom-sec", { ar: "قديم" }, 0.5);
    expect(document.querySelector<HTMLElement>("[data-inline-bar]")?.style.transform).toBe("scale(2)");
  });

  it("names a line whose words are split over several parts as one that cannot be typed", () => {
    mountBridge();
    const field = makeField(makeSection("split-sec"), "headline.title", "كلمة ");
    field.appendChild(document.createElement("b")).textContent = "ملونة";
    parentPostMessage.mockClear();
    tapOn(field);
    expect(posted("text_tapped")).toEqual([
      expect.objectContaining({ section_id: "split-sec", field_path: "headline.title", typable: false }),
    ]);
    expect(posted("section_clicked")).toHaveLength(1);
    // An answer all the same opens nothing: there is no line to type on.
    openLine("split-sec", { ar: "كلمة ملونة" });
    expect(field.hasAttribute("contenteditable")).toBe(false);
  });

  it("responds to request_all_rects with every section rect", () => {
    mountBridge();
    makeSection("rects-a");
    makeSection("rects-b");
    parentPostMessage.mockClear();

    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "http://localhost:3000",
        data: { source: "schn-editor", type: "request_all_rects" },
      }),
    );

    const all = parentPostMessage.mock.calls.find(
      ([m]) => m?.type === "all_rects",
    );
    expect(all?.[0].rects).toHaveLength(2);
    expect(all?.[0].rects.map((r: { section_id: string }) => r.section_id)).toEqual(
      ["rects-a", "rects-b"],
    );
  });

  it("sends the section rects by itself when the page changes height, not on every frame", () => {
    vi.useFakeTimers();
    let grow: () => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(onResize: () => void) {
          grow = onResize;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    try {
      mountBridge();
      makeSection("grown");
      parentPostMessage.mockClear();
      const sent = () => parentPostMessage.mock.calls.filter(([m]) => m?.type === "all_rects");
      for (let frame = 0; frame < 6; frame++) {
        grow();
        vi.advanceTimersByTime(16);
      }
      expect(sent()).toHaveLength(0);
      vi.advanceTimersByTime(200);
      expect(sent()).toHaveLength(1);
      expect(sent()[0][0].rects[0].section_id).toBe("grown");
      unmountBridge();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("posts section_context_menu on right-click", () => {
    mountBridge();
    const section = makeSection("ctx-sec");
    parentPostMessage.mockClear();

    section.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 240,
      }),
    );

    const ctx = parentPostMessage.mock.calls.find(
      ([m]) => m?.type === "section_context_menu",
    );
    expect(ctx?.[0]).toMatchObject({
      source: "schn-preview",
      type: "section_context_menu",
      section_id: "ctx-sec",
      x: 120,
      y: 240,
    });
  });
});
