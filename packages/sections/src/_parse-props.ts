// =====================================================================
// Reading a section's props
// =====================================================================
// Many sections take a list of up to so many items, and a section whose
// props break its schema is not drawn at all. One item too many must cost
// the merchant that item, not the whole section: a list is read up to its
// limit, the way every section already slices what it shows.
// =====================================================================

import type { z } from "zod";

/** `props` with every list these issues call too long cut to its limit, or
 *  null when something else is wrong with them too. */
function cutLists(props: unknown, issues: readonly z.core.$ZodIssue[]): unknown {
  const cuts = issues.flatMap((i) => (i.code === "too_big" && i.origin === "array" ? [{ path: i.path, length: Number(i.maximum) }] : []));
  if (cuts.length < issues.length) return null;
  const root = { props: structuredClone(props) };
  for (const { path, length } of cuts) {
    const list = ["props", ...path].reduce<unknown>((holder, key) => (holder as Record<PropertyKey, unknown>)[key], root);
    (list as unknown[]).length = length;
  }
  return root.props;
}

export function parseSectionProps<T>(schema: z.ZodType<T>, props: unknown): z.ZodSafeParseResult<T> {
  let read = schema.safeParse(props);
  // A list's own limit is reported before those of the lists inside its
  // items, so each pass goes one level deeper.
  while (!read.success) {
    props = cutLists(props, read.error.issues);
    if (props === null) break;
    read = schema.safeParse(props);
  }
  return read;
}
