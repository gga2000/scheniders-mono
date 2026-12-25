// =====================================================================
// Rich text: the product description a merchant writes with the editor
// =====================================================================
// The merchant app's description editor saves HTML; descriptions typed
// before it, imported or written by a tool are plain text. The store never
// puts either into the page as markup: it reads the few things the editor
// can make (paragraphs, headings, lists, bold, italic, underline, strike,
// links, a side to lean to) into plain data, and draws that as text.
// Everything else in the markup is dropped and its words kept, so nothing in
// it can ever run.
// =====================================================================

export type RichMark = "strong" | "em" | "u" | "s";

/** A stretch of words that reads the same way. */
export interface RichRun {
  text: string;
  marks?: RichMark[];
  href?: string;
}

/** The side a paragraph leans to, when the merchant picked one. */
export type RichAlign = "left" | "center" | "right";

export type RichBlock =
  | { kind: "heading" | "text"; runs: RichRun[]; align?: RichAlign }
  | { kind: "list"; ordered: boolean; items: RichRun[][] };

/** The tags the editor writes: text holding none of them is plain text, and
 *  stays exactly as it was typed ("size < 40", its own line breaks). */
const EDITOR_TAG = /<\/?(?:p|br|h[1-6]|ul|ol|li|blockquote|pre|hr|strong|b|em|i|u|s|a|code)(?:\s[^>]*)?\/?>/i;

export function isRichText(value: string): boolean {
  return EDITOR_TAG.test(value);
}

const MARKS: Record<string, RichMark> = { strong: "strong", b: "strong", em: "em", i: "em", u: "u", s: "s", del: "s", strike: "s" };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Each entity once: "&amp;lt;" is the text "&lt;", not a tag's start. */
function decode(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = dec ? Number(dec) : parseInt(hex ?? "", 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

/** Where a link may lead: the web, the shop itself, a call or a mail. */
function safeHref(attributes: string): string | undefined {
  const raw = attributes.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const href = decode(raw?.[1] ?? raw?.[2] ?? "").trim();
  return /^(?:https?:\/\/|\/(?!\/)|tel:|mailto:)/i.test(href) ? href : undefined;
}

const alignOf = (attributes: string): RichAlign | undefined =>
  attributes.match(/text-align:\s*(left|center|right)/i)?.[1].toLowerCase() as RichAlign | undefined;

/** Runs without the empty space around the block, or none at all. */
function trimRuns(runs: RichRun[]): RichRun[] {
  const kept = runs.filter((r) => r.text !== "");
  if (kept.length === 0) return [];
  kept[0] = { ...kept[0], text: kept[0].text.trimStart() };
  const last = kept.length - 1;
  kept[last] = { ...kept[last], text: kept[last].text.trimEnd() };
  const filled = kept.filter((r) => r.text !== "");
  return filled.length < kept.length ? trimRuns(filled) : filled;
}

/** What a description says, block by block. Plain text is one block a paragraph. */
export function readRichText(value: string): RichBlock[] {
  if (!isRichText(value)) {
    return value
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((text) => ({ kind: "text", runs: [{ text }] }));
  }

  const blocks: RichBlock[] = [];
  const marks: RichMark[] = [];
  // The lists open around the words, outermost first ("true" = numbered).
  const lists: boolean[] = [];
  let listStarted = false;
  let href: string | undefined;
  let runs: RichRun[] = [];
  let next: { kind: "heading" | "text"; align?: RichAlign } = { kind: "text" };

  // The words read so far become a block of their own.
  const close = () => {
    const words = trimRuns(runs);
    const { kind, align } = next;
    runs = [];
    next = { kind: "text" };
    if (words.length === 0) return;
    if (lists.length === 0) {
      blocks.push({ kind, runs: words, ...(align ? { align } : {}) });
      return;
    }
    // A list inside a list carries on as one list: a phone has no room for two.
    const open = blocks.at(-1);
    if (listStarted && open?.kind === "list") open.items.push(words);
    else blocks.push({ kind: "list", ordered: lists[0], items: [words] });
    listStarted = true;
  };

  const source = value.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  for (const [, slash, tag, attributes, text] of source.matchAll(/<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+|<)/gi)) {
    if (text !== undefined) {
      const words = decode(text.replace(/[ \t\r\n\f]+/g, " "));
      if (words) runs.push({ text: words, ...(marks.length > 0 ? { marks: [...new Set(marks)] } : {}), ...(href ? { href } : {}) });
      continue;
    }
    const name = tag.toLowerCase();
    const opens = slash === "";
    if (name in MARKS) {
      if (opens) marks.push(MARKS[name]);
      else if (marks.includes(MARKS[name])) marks.splice(marks.lastIndexOf(MARKS[name]), 1);
    } else if (name === "a") {
      href = opens ? safeHref(attributes) : undefined;
    } else if (name === "br") {
      runs.push({ text: "\n" });
    } else if (name === "ul" || name === "ol") {
      close();
      if (opens) lists.push(name === "ol");
      else lists.pop();
      if (lists.length === 0) listStarted = false;
    } else if (/^(?:p|div|li|blockquote|pre|hr|h[1-6])$/.test(name)) {
      close();
      if (opens) next = { kind: /^h[1-6]$/.test(name) ? "heading" : "text", align: alignOf(attributes) };
    }
  }
  close();
  return blocks;
}

const wordsOf = (runs: readonly RichRun[]): string =>
  runs
    .map((r) => r.text)
    .join("")
    .replace(/ *\n */g, "\n");

/**
 * A description as plain words with its line breaks: for every place that
 * shows it as text, search, link previews and structured data. Plain text
 * comes back untouched.
 */
export function richTextToPlain(value: string): string {
  if (!isRichText(value)) return value;
  return readRichText(value)
    .map((block, i, all) => {
      const last = i === all.length - 1;
      if (block.kind === "list") {
        const lines = block.items.map((item, n) => `${block.ordered ? `${n + 1}.` : "•"} ${wordsOf(item)}`);
        return lines.join("\n") + (last ? "" : "\n\n");
      }
      return wordsOf(block.runs) + (last ? "" : block.kind === "heading" ? "\n" : "\n\n");
    })
    .join("");
}

/**
 * Plain text as the description editor takes it in: a blank line starts a
 * paragraph and a line break stays one. Handed over as it is, the editor
 * would read it as markup and run its lines together.
 */
export function plainTextToRich(value: string): string {
  if (isRichText(value) || value.trim() === "") return value;
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return value
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}
