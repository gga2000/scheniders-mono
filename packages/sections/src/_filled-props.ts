// =====================================================================
// A filled-in example of a section, built from its own schema
// =====================================================================
// Default props leave most lists and pictures empty, and an empty section
// proves nothing about its markup. These helpers read a section's Zod schema
// and answer every field the defaults leave out, then list one version per
// value of every choice at the top of the schema (`layout`, `style`, `look`...).
// A section or a layout added later is covered without touching the tests.
// =====================================================================

import type { AnySectionDefinition } from "./_types";
import { plainProduct, variantProduct } from "./_pdp-fixtures";

/** The parts of a Zod schema's definition these helpers read. */
export interface SchemaNode {
  def: {
    type: string;
    shape?: Record<string, SchemaNode>;
    innerType?: SchemaNode;
    element?: SchemaNode;
    in?: SchemaNode;
    options?: SchemaNode[];
    entries?: Record<string, string | number>;
    values?: unknown[];
  };
}

type Props = Record<string, unknown>;

const WRAPPERS = new Set(["optional", "nullable", "default", "prefault", "catch", "readonly", "nonoptional"]);

const OPTIONAL = new Set(["optional", "catch", "default"]);

/** The schema itself, without the wrappers that say how it may be missing. */
export function unwrap(node: SchemaNode): SchemaNode {
  let at = node;
  while (WRAPPERS.has(at.def.type) && at.def.innerType) at = at.def.innerType;
  return at.def.type === "pipe" && at.def.in ? unwrap(at.def.in) : at;
}

/** What a schema holds under one step of a field's path. */
export function childOf(node: SchemaNode | undefined, step: string | number): SchemaNode | undefined {
  if (!node) return undefined;
  const { def } = unwrap(node);
  if (def.type === "array") return def.element;
  if (def.type === "union") return def.options?.map((option) => childOf(option, step)).find(Boolean);
  return def.shape?.[step];
}

/** A text a merchant writes in each language of the shop. */
export function isLocalizedText(node: SchemaNode | undefined): boolean {
  const shape = node && unwrap(node).def.shape;
  return Boolean(shape && "ar" in shape && "en" in shape);
}

/** The same props, each localized text now holding the name of its own field.
 *  `gap`: the first entry of every list has no words yet, so a section that
 *  leaves it out must still name the others by their place in the list. */
export function named(node: SchemaNode | undefined, value: unknown, gap = false, path = "", empty = false): unknown {
  if (value === undefined || value === null) return value;
  if (isLocalizedText(node)) return { ar: empty ? "" : `§${path}§` };
  if (Array.isArray(value)) {
    return value.map((item, i) => named(childOf(node, i), item, gap, `${path}[${i}]`, empty || (gap && i === 0)));
  }
  if (typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, named(childOf(node, key), item, gap, path ? `${path}.${key}` : key, empty)]),
  );
}

/** Points at one of the store's own records: a made-up value would empty the section. */
const REFERENCE = /(_keys?|_slugs?|_value|_ids?)$/;

/** Choices that only pick a colour or a crop: same markup, so one is enough. */
const PAINT_ONLY = /^bg$|color|tint|accent|focal|ratio|aspect|align/;

/** Text a merchant could have typed into the field called `key`. */
function textFor(key: string, at: number): string {
  if (/video/.test(key)) return "https://cdn.example.com/fixture/clip.mp4";
  if (/image|photo|logo|poster|src|avatar|picture/.test(key)) return "https://cdn.example.com/fixture/cover.jpg";
  if (/href|url|link|path/.test(key)) return "/products";
  if (/phone|whatsapp/.test(key)) return "07701234567";
  if (/(_at|date|deadline)$/.test(key)) return "2027-01-10T18:00:00Z";
  if (/icon/.test(key)) return "verified";
  return `نص تجريبي ${at + 1}`;
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

function fill(node: SchemaNode, key: string, current: unknown, at = 0): unknown {
  if (REFERENCE.test(key)) {
    if (current !== undefined || OPTIONAL.has(node.def.type)) return current;
    return unwrap(node).def.type === "array" ? [] : (at === 0 ? variantProduct : plainProduct).id;
  }
  const schema = unwrap(node);
  const { def } = schema;
  switch (def.type) {
    case "object": {
      const shape = def.shape ?? {};
      const have = (current ?? {}) as Props;
      const out: Props = { ...have };
      for (const [k, child] of Object.entries(shape)) {
        // One language is enough, and `ar` is the one stores are written in.
        if (isLocalizedText(schema) && k !== "ar") continue;
        out[k] = fill(child, isLocalizedText(schema) ? key : k, have[k], at);
      }
      return out;
    }
    case "array":
      return !isEmpty(current) || !def.element
        ? current
        : [0, 1].map((n) => fill(def.element as SchemaNode, key, undefined, n));
    case "string":
      return isEmpty(current) ? textFor(key, at) : current;
    case "number":
      return current ?? 3;
    case "boolean":
      return current ?? true;
    case "enum":
      return current ?? Object.values(def.entries ?? {})[0];
    case "literal":
      return current ?? def.values?.[0];
    case "union":
      return current ?? (def.options?.[0] ? fill(def.options[0], key, undefined, at) : undefined);
    default:
      return current;
  }
}

/**
 * Examples with every field filled in: each `layout` in turn, and within each
 * layout the other choices step through their values together, so every value
 * is drawn without drawing every combination.
 */
export function filledExamples(section: AnySectionDefinition): { label: string; props: Props }[] {
  const schema = section.schema as unknown as SchemaNode;
  const defaults = section.defaultProps as Props;
  const full = fill(schema, "", defaults) as Props;

  // What the defaults leave open stays open first: that is a look of its own.
  const choices = new Map<string, unknown[]>();
  for (const [key, child] of Object.entries(unwrap(schema).def.shape ?? {})) {
    const { type, entries } = unwrap(child).def;
    if (type !== "enum") continue;
    full[key] = defaults[key];
    if (PAINT_ONLY.test(key)) continue;
    choices.set(key, [...new Set([defaults[key], ...Object.values(entries ?? {})])]);
  }
  const layouts = choices.get("layout") ?? [undefined];
  const others = [...choices].filter(([key]) => key !== "layout");
  const rounds = Math.max(1, ...others.map(([, values]) => values.length));

  return layouts.flatMap((layout) =>
    Array.from({ length: rounds }, (_, round) => {
      const picked = Object.fromEntries(others.map(([key, values]) => [key, values[round % values.length]]));
      if (choices.has("layout")) picked.layout = layout;
      return { label: JSON.stringify(picked), props: { ...full, ...picked } };
    }),
  );
}
