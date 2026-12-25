// =====================================================================
// field-path: a value inside a config, by its path
// =====================================================================
// The store editor and the page it shows both reach into the same store
// config by path: a section names the line a merchant can type on
// (`items[2].title_i18n`), the editor saves that one field, and the page
// shows the words before the save comes back. One reading of a path, so the
// two never put words in different places.
// =====================================================================

export type FieldPath = readonly (string | number)[];

/** `foo.bar[2].baz`, or `foo.bar.2.baz`, as its keys and list positions. */
export function parseFieldPath(path: string): (string | number)[] {
  return (path.match(/[^.[\]]+/g) ?? []).map((key) => (/^\d+$/.test(key) ? Number(key) : key));
}

/** The value at `path`, or undefined where the path leads nowhere. */
export function readAtPath(root: unknown, path: FieldPath): unknown {
  let at: unknown = root;
  for (const key of path) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string | number, unknown>)[key];
  }
  return at;
}

function copyFor(value: unknown, key: string | number): Record<string | number, unknown> {
  if (typeof key === "number") return (Array.isArray(value) ? value.slice() : []) as unknown as Record<number, unknown>;
  return value !== null && typeof value === "object" && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {};
}

/**
 * `root` with `value` at `path`. What lies along the path is copied, the rest
 * keeps its identity, and a missing object or list on the way is made.
 */
export function setAtPath<T>(root: T, path: FieldPath, value: unknown): T {
  if (path.length === 0) return value as T;
  const [key, ...rest] = path;
  const copy = copyFor(root, key);
  copy[key] = setAtPath(copy[key], rest, value);
  return copy as T;
}
