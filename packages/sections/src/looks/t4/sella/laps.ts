// Sella's coloured blocks slide up over the one before them, and only over one
// another: whatever else stands there keeps its last lines. The opening's
// photo hangs a little lower on a short phone; with none of them after it, it
// ends where the opening does.
const OWN = ":is([data-section-type=basket_list],[data-section-type=market_aisles],[data-section-type=dish_basket])";

/** Goes before a block's selector: it comes right after one of them. */
export const AFTER_OWN = `main>div:has(>${OWN})+div`;
/** Goes before a block's selector: none of them comes right after it. */
export const BEFORE_OTHERS = `main>div:not(:has(+div>${OWN}))`;
