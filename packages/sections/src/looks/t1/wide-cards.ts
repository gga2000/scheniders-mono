// Which cards of a home shelf are wide, two pieces to a row on phones and four
// on wider screens. The products over a full row take two places, so no count
// of them leaves a hole. A catalogue has no such cards: its count follows the
// shopper's filters.

/** `grid` is the shelf's own class; every selector returned is one card. */
export function wideCards(grid: string) {
  const shelf = `[data-layer=cards]${grid}`;
  const holding = (count: string) => `${shelf}:has(>:last-child${count})`;
  const wide = `:is(${holding(":nth-child(-n+2)")}>*,${holding(":nth-child(4n+3)")}>:first-child,${holding(":nth-child(4n+2):nth-child(n+6)")}>:is(:first-child,:nth-child(6)),${holding(":nth-child(4n+1):nth-child(n+5)")}>:is(:first-child,:nth-last-child(-n+2)),${holding(":nth-child(4n):nth-child(n+8)")}>:is(:first-child,:nth-child(6),:nth-last-child(-n+2)))`;
  return {
    phone: `:is(${holding(":nth-child(2n+1)")}>:first-child,${holding(":nth-child(2n):nth-child(-n+6)")}>:is(:first-child,:last-child),${holding(":nth-child(2n):nth-child(n+8)")}>:is(:first-child,:nth-child(6)))`,
    wide,
    /** A shop with one piece: it stands in the middle of the row. */
    alone: `${wide}:only-child`,
  };
}
