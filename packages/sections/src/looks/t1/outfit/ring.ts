export type End = "before" | "after";

/** The pieces that stand past the ends of a strip, in the strip's own order,
 *  as if it ran in a ring. The one beside the strip can come to the middle;
 *  of the one beyond it only an edge is ever seen. */
export function pastEnds<T>(list: readonly T[]): Record<End, { at: number; piece: T }[]> {
  const n = list.length;
  const twin = (at: number) => ({ at, piece: list[at] });
  return n < 2 ? { before: [], after: [] } : { before: [twin(n - 2), twin(n - 1)], after: [twin(0), twin(1)] };
}
