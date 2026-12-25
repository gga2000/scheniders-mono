// =====================================================================
// Write on the page itself (editor preview)
// =====================================================================
// The merchant taps a line in the preview and types there. The preview
// finds the line; the editor holds the texts, so the two talk:
//
//   1. a tap on a marked line   → `text_tapped`       (preview → editor)
//      `typable: false` when its words cannot be typed over where they
//      stand (a discount worked out from the prices, an icon among them).
//   2. the texts of that line   → `inline_edit_open`  (editor → preview)
//      in every language the shop has. No answer = this line cannot be
//      typed here (that, a list, a text shown to one audience only); the
//      editor opens its section's form at that field instead.
//   3. typing                   → `inline_edit_commit` with its language
//   4. done                     → `inline_edit_end`
//
// A small bar beside the line switches the language, puts the text back,
// and ends. React drew the line, so its own text node is only ever
// rewritten, never thrown away: a later render finds what it left.
// =====================================================================

import type { LocaleCode } from "@scheniders/shared";
import { readsRtl } from "@scheniders/sections/helpers/reading";

export interface InlineEditOpen {
  section_id: string;
  field_path: string;
  /** The language the page is shown in. */
  locale: LocaleCode;
  /** The shop's languages, the page's own first. */
  locales: LocaleCode[];
  values: Partial<Record<LocaleCode, string>>;
  labels: { done: string; undo: string };
}

export type InlineEditMessage =
  | { source: "schn-preview"; type: "text_tapped"; section_id: string; field_path: string; typable: boolean }
  | { source: "schn-preview"; type: "inline_edit_begin"; section_id: string }
  | {
      source: "schn-preview";
      type: "inline_edit_commit";
      section_id: string;
      field_path: string;
      locale: LocaleCode;
      value: string;
    }
  | { source: "schn-preview"; type: "inline_edit_end"; reverted: boolean };

export interface InlineTextEditor {
  /** A tap at `x, y` on `target`: true when it landed on a line that can be typed on. */
  tap: (target: EventTarget | null, sectionId: string, x: number, y: number) => boolean;
  /** The editor's answer to `text_tapped`. */
  open: (msg: InlineEditOpen) => void;
  close: (revert: boolean) => void;
  /** Whether a click belongs to the line being typed on, or to its bar. */
  owns: (node: EventTarget | null) => boolean;
  sectionId: () => string | null;
  dispose: () => void;
}

/** Typing this long without a pause reaches the editor as one change, so one
 *  step back in the editor takes back a thought, not a letter. */
const PAUSE_MS = 900;

const LANGUAGE_NAME: Record<LocaleCode, string> = { ar: "العربية", en: "English", ku: "کوردی" };

const ICON = {
  done: '<path d="M20 6 9 17l-5-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
};

const CSS_TEXT = `
[data-section-id] [data-i18n-field]:not([data-i18n-field=""]) {
  outline: 2px solid transparent;
  outline-offset: 4px;
  border-radius: 4px;
  transition: outline-color 120ms ease-out;
}
@media (hover: hover) {
  [data-section-id] [data-i18n-field]:not([data-i18n-field=""]):hover {
    cursor: text;
    outline-color: rgb(247 219 23 / 0.75);
  }
}
[data-section-id] [data-inline-editing="true"] {
  outline: 2px solid #f7db17 !important;
  outline-offset: 4px;
  border-radius: 4px;
  cursor: text;
  white-space: pre-wrap;
  min-width: 2ch;
  -webkit-user-select: text;
  user-select: text;
}
[data-inline-editing="true"]:empty::before { content: attr(data-inline-empty); opacity: 0.4; }
[data-inline-bar] {
  position: fixed; z-index: 2147483000; display: flex; align-items: center; gap: 2px;
  padding: 4px; border-radius: 999px; background: #33241f; color: #fff6e4;
  font: 600 13px/1 system-ui, sans-serif; box-shadow: 0 8px 24px rgb(0 0 0 / 0.28);
  direction: ltr;
}
[data-inline-bar] button {
  display: inline-flex; align-items: center; justify-content: center; min-width: 32px; height: 32px;
  padding: 0 10px; border: 0; border-radius: 999px; background: transparent; color: inherit;
  font: inherit; cursor: pointer;
}
[data-inline-bar] button:hover { background: rgb(255 246 228 / 0.14); }
[data-inline-bar] button[aria-pressed="true"] { background: #fff6e4; color: #33241f; }
[data-inline-bar] button[data-act="done"] { background: #efff00; color: #33241f; }
[data-inline-bar] button[data-act] { padding: 0; width: 32px; }
[data-inline-bar] svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
`;

/** Nearest marked line around the tap. */
function lineAt(target: EventTarget | null): { el: HTMLElement; field: string } | null {
  const el = target instanceof Element ? target.closest<HTMLElement>("[data-i18n-field]") : null;
  const field = el?.getAttribute("data-i18n-field");
  return el && field ? { el, field } : null;
}

/**
 * True when the tap is on a control that sits inside the line (a link in a
 * paragraph). A line that is itself a button is typed on like any other.
 */
function onInnerControl(target: EventTarget | null, line: HTMLElement): boolean {
  if (!(target instanceof Element)) return false;
  const control = target.closest("a, button, input, textarea, select, label, [role='button']");
  return control !== null && control !== line && line.contains(control);
}

/**
 * The element that holds the line's words and nothing else. A line with an
 * icon or a coloured word in it has the words split over several nodes;
 * typing over those would throw away what React drew, so it has none.
 */
function wordsOf(line: HTMLElement): { el: HTMLElement; node: Text } | null {
  let el = line;
  for (;;) {
    const only = el.childNodes.length === 1 ? el.firstChild : null;
    if (only instanceof Text) return { el, node: only };
    const withWords = Array.from(el.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement && (c.textContent ?? "").trim() !== "",
    );
    const loose = Array.from(el.childNodes).some((n) => n instanceof Text && (n.nodeValue ?? "").trim() !== "");
    if (loose || withWords.length !== 1) return null;
    el = withWords[0];
  }
}

function caretAt(el: HTMLElement, x: number, y: number): void {
  const selection = window.getSelection();
  if (!selection) return;
  let range: Range | null = null;
  if (typeof document.caretRangeFromPoint === "function") range = document.caretRangeFromPoint(x, y);
  if (!range || !el.contains(range.startContainer)) {
    range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

export function createInlineTextEditor(post: (msg: InlineEditMessage) => void): InlineTextEditor {
  const style = document.createElement("style");
  style.setAttribute("data-schn-inline-edit", "");
  style.textContent = CSS_TEXT;
  document.head.appendChild(style);

  let tapped: { sectionId: string; field: string; el: HTMLElement; node: Text; x: number; y: number } | null = null;
  let editing: {
    msg: InlineEditOpen;
    el: HTMLElement;
    node: Text;
    /** The line as the page shows it, before any typing. */
    shown: string;
    locale: LocaleCode;
    /** What each language held when the line was opened, and holds now. */
    first: Partial<Record<LocaleCode, string>>;
    now: Partial<Record<LocaleCode, string>>;
    sent: Partial<Record<LocaleCode, string>>;
    bar: HTMLElement;
    stop: () => void;
  } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const setWords = (value: string): void => {
    if (!editing) return;
    editing.node.nodeValue = value;
    if (value === "") editing.el.replaceChildren();
    else editing.el.replaceChildren(editing.node);
  };

  const readWords = (): string => (editing?.el.textContent ?? "").replace(/\u00a0/g, " ");

  const send = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!editing) return;
    const { locale, now, sent, msg } = editing;
    const value = now[locale] ?? "";
    if (value === (sent[locale] ?? "")) return;
    sent[locale] = value;
    post({
      source: "schn-preview",
      type: "inline_edit_commit",
      section_id: msg.section_id,
      field_path: msg.field_path,
      locale,
      value,
    });
  };

  const place = (): void => {
    if (!editing) return;
    const line = editing.el.getBoundingClientRect();
    const bar = editing.bar.getBoundingClientRect();
    const below = line.bottom + 12;
    const top = below + bar.height > window.innerHeight - 8 ? line.top - bar.height - 12 : below;
    const width = document.documentElement.clientWidth;
    const middle = line.left + line.width / 2 - bar.width / 2;
    editing.bar.style.top = `${Math.max(8, top)}px`;
    editing.bar.style.left = `${Math.max(8, Math.min(middle, width - bar.width - 8))}px`;
  };

  const paintBar = (): void => {
    if (!editing) return;
    for (const b of editing.bar.querySelectorAll<HTMLButtonElement>("button[data-locale]")) {
      b.setAttribute("aria-pressed", b.dataset.locale === editing.locale ? "true" : "false");
    }
  };

  const showLanguage = (next: LocaleCode): void => {
    if (!editing || editing.locale === next) return;
    send();
    editing.locale = next;
    setWords(editing.now[next] ?? "");
    editing.el.dataset.inlineEmpty = LANGUAGE_NAME[next];
    editing.el.style.direction = readsRtl(next) ? "rtl" : "ltr";
    paintBar();
    editing.el.focus();
    caretAt(editing.el, -1, -1);
    place();
  };

  const putBack = (): void => {
    if (!editing) return;
    editing.now[editing.locale] = editing.first[editing.locale] ?? "";
    setWords(editing.now[editing.locale] ?? "");
    send();
    editing.el.focus();
    caretAt(editing.el, -1, -1);
    place();
  };

  const makeBar = (msg: InlineEditOpen): HTMLElement => {
    const bar = document.createElement("div");
    bar.setAttribute("data-inline-bar", "");
    bar.setAttribute("role", "toolbar");
    if (msg.locales.length > 1) {
      for (const locale of msg.locales) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.locale = locale;
        b.lang = locale;
        b.textContent = LANGUAGE_NAME[locale];
        b.addEventListener("click", () => showLanguage(locale));
        bar.appendChild(b);
      }
    }
    for (const act of ["undo", "done"] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.act = act;
      b.setAttribute("aria-label", msg.labels[act]);
      b.title = msg.labels[act];
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[act]}</svg>`;
      b.addEventListener("click", () => (act === "undo" ? putBack() : close(false)));
      bar.appendChild(b);
    }
    // A press on the bar must not take the caret out of the line.
    bar.addEventListener("pointerdown", (e) => e.preventDefault());
    bar.addEventListener("mousedown", (e) => e.preventDefault());
    return bar;
  };

  function close(revert: boolean): void {
    if (!editing) return;
    const { msg, el, node, first, now, sent, shown, bar, stop } = editing;
    if (revert) {
      // Take back whatever a pause already sent, in every language.
      for (const locale of msg.locales) {
        if ((sent[locale] ?? "") === (first[locale] ?? "")) continue;
        post({
          source: "schn-preview",
          type: "inline_edit_commit",
          section_id: msg.section_id,
          field_path: msg.field_path,
          locale,
          value: first[locale] ?? "",
        });
      }
      if (timer) clearTimeout(timer);
      timer = null;
    } else {
      send();
    }
    stop();
    bar.remove();
    // The page shows its own language again, whichever was typed last. An
    // emptied line shows what the store puts there once the editor sends
    // the page back.
    const kept = now[msg.locale] ?? "";
    node.nodeValue = revert || kept === (first[msg.locale] ?? "") || kept === "" ? shown : kept;
    el.replaceChildren(node);
    el.removeAttribute("contenteditable");
    el.removeAttribute("data-inline-editing");
    delete el.dataset.inlineEmpty;
    el.style.direction = "";
    editing = null;
    post({ source: "schn-preview", type: "inline_edit_end", reverted: revert });
  }

  const tap: InlineTextEditor["tap"] = (target, sectionId, x, y) => {
    const line = lineAt(target);
    if (!line || onInnerControl(target, line.el)) return false;
    const words = wordsOf(line.el);
    tapped = words && { sectionId, field: line.field, ...words, x, y };
    post({
      source: "schn-preview",
      type: "text_tapped",
      section_id: sectionId,
      field_path: line.field,
      typable: words !== null,
    });
    return words !== null;
  };

  const open = (msg: InlineEditOpen): void => {
    const at = tapped;
    if (!at || at.sectionId !== msg.section_id || at.field !== msg.field_path || !at.el.isConnected) return;
    tapped = null;
    if (editing) close(false);
    const { el, node } = at;
    const shown = node.nodeValue ?? "";
    // Nothing written yet: the page shows the section's own words, and
    // typing starts from them.
    const start = msg.values[msg.locale]?.trim() ? (msg.values[msg.locale] ?? "") : shown;
    const first = { ...msg.values, [msg.locale]: start };
    const bar = makeBar(msg);
    const onInput = (): void => {
      if (!editing) return;
      editing.now[editing.locale] = readWords();
      if (timer) clearTimeout(timer);
      timer = setTimeout(send, PAUSE_MS);
      place();
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        close(false);
      }
    };
    const onBlur = (): void => close(false);
    el.setAttribute("contenteditable", "plaintext-only");
    el.setAttribute("data-inline-editing", "true");
    el.dataset.inlineEmpty = LANGUAGE_NAME[msg.locale];
    el.addEventListener("input", onInput);
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("blur", onBlur);
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    document.body.appendChild(bar);
    editing = {
      msg,
      el,
      node,
      shown,
      locale: msg.locale,
      first,
      now: { ...first },
      sent: { ...first },
      bar,
      stop: () => {
        el.removeEventListener("input", onInput);
        el.removeEventListener("keydown", onKeyDown);
        el.removeEventListener("blur", onBlur);
        window.removeEventListener("scroll", place, { capture: true });
        window.removeEventListener("resize", place);
      },
    };
    if (start !== shown) setWords(start);
    paintBar();
    el.focus();
    caretAt(el, at.x, at.y);
    place();
    post({ source: "schn-preview", type: "inline_edit_begin", section_id: msg.section_id });
  };

  return {
    tap,
    open,
    close,
    owns: (node) =>
      editing !== null && node instanceof Node && (editing.el.contains(node) || editing.bar.contains(node)),
    sectionId: () => editing?.msg.section_id ?? null,
    dispose: () => {
      close(false);
      style.remove();
    },
  };
}
