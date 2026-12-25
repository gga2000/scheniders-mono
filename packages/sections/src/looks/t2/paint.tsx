// The drawings a look is made of (its plate, pegboard, stripes, beam). Every
// section that uses one brings them along, so it still looks right when a
// merchant adds it to a store wearing another look. React keeps one copy.

export function Paint({ look, css }: { look: string; css: string }) {
  return (
    <style href={`bk-t2-${look}-parts`} precedence="bk-sections">
      {css}
    </style>
  );
}
