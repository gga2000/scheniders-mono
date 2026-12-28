// − n + on a small tile: it lies over the price's line while it is in use, then
// folds into the count (add.client.tsx, `folds`), where the add button stood.
// How it opens and folds is the same in every look; each says where that line is.

interface Fold {
  /** The − n + row. */
  steps: string;
  /** The box both it and the price stand in, and the price inside it. */
  row: string;
  price: string;
  /** How wide the count is, which is the add button's own width. */
  count: string;
  /** How wide − n + lies open, and the room under it and beside it in its row. */
  width?: string;
  foot?: string;
  side?: string;
}

export const foldsOver = ({ steps, row, price, count, width = "100%", foot = "0", side = "0" }: Fold): string => `
${steps}{--fold:${count};position:absolute;bottom:${foot};inset-inline-end:${side};z-index:10;width:${width};overflow:hidden}
${steps}>button{width:var(--fold);transition:opacity .18s}
${steps}[data-folded]{width:var(--fold);justify-content:center}
${steps}[data-folded]>button{width:0;opacity:0;visibility:hidden}
${steps}[data-folded]>[data-unfold]{display:block;width:var(--fold);opacity:1;visibility:visible}
${row}:has(${steps}:not([data-folded])) ${price}{opacity:0}
@media (prefers-reduced-motion:no-preference){
${row} ${price}{transition:opacity .16s}
${steps}{transition:width .3s cubic-bezier(.2,.8,.2,1)}
${steps}:not([data-folded]){animation:t2-unfold .3s cubic-bezier(.2,.8,.2,1)}
}`;

/** Goes with it, once in a look's CSS. */
export const UNFOLD = "@keyframes t2-unfold{from{width:var(--fold)}}";
