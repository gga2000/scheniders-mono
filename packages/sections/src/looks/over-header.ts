// What a shop may have over its header: its own line of words, a line with a
// clock, or the strip over a shop that is only being looked at. An opening that
// fills the first screen takes their height from its own, so its button stays
// on that screen: var(--line-over,0px) and var(--strip-over,0px).
// Text only: the store editor may read it.

export const OVER_HEADER_CSS = `
[data-store-root]:has(>[data-section-type=announcement_bar]>*){--line-over:37px}
[data-store-root]:has(>[data-section-type=countdown_announcement]>*){--line-over:56px}
body:has([data-look-strip]){--strip-over:52px}
`;
