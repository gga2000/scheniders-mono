/** One look's own CSS, hoisted once per page however many of its parts are
 *  on it. Every section brings its own, so it looks the same in any store. */
export function LookStyle({ id, css }: { id: string; css: string }) {
  return (
    <style href={`bk-t4-${id}`} precedence="bk-sections">
      {css}
    </style>
  );
}
