// The library's own parts, for a shop that adds one. They are drawn for dark
// ink on a pale page; in these looks the page may be a strong colour and the
// ink white, so each part gets the words that read on the ground it paints.
// - Words on a filled block: ink or the page colour while one of them reads
//   there, else plain white or black (`--bk-words-on-…`).
// - The needs, the products of the colour field and the cards of the age grid
//   stand on pale tiles that no shop's colours change (or on a tint, or on the
//   accent, by turns): a tile takes the darker of ink and page.
// - An empty field's example is as pale as it can be and still be read.
const NEEDS = "[data-section-type=need_tiles] [data-need-tile]";
const COLOR_FIELD = "[data-section-type=hero_color_field] :is([data-color-slide],[data-color-dot])";
const AGE_CARD = "[data-section-type=age_grid] [data-kids-card]";
// The steps from order to door on their dark band: the line, its rings and the
// small title take the shop's second colour while it reads there.
const STEPS = "[data-order-timeline=dark]";
// The headline over a photo of the food, and a story's words over its photo.
// Whatever the photo and however long the words, their ground goes as far as
// they do.
const MENU_WORDS = "[data-hero-menu]>div:has(>h1)";
const STORY_WORDS = "[data-hero-stories] div:has(>[data-story-cta])";
// A button on a block in the shop's main colour is a piece of the page: in the
// block's own colour, or a thin veil over it, it does not look like one.
const ON_PRIMARY = ":is([data-section-type=cta_banner] .bg-bk-primary:not([data-cta-tone]):not(:has([data-layer])) a,[data-gift-teaser] button)";
export const STRIP = "[data-section-type=marquee_strip]";
// These looks set a title large and plain; a smear under its letters is
// another look's hand, and in a dark main colour it swallows them.
const SMEAR = ".scribble-underline::after";
// The first line's plus sign, on a tile of the accent: less of it, so the sign
// reads on a dark page too.
const ACCENT_CHIP = '[data-section-type=accordion_richtext] summary>span[style*="--bk-accent"]';

/** `root` is every page of a look on such a ground. */
export const readyParts = (root: string) => `
${root}{--bk-on-secondary:var(--bk-words-on-secondary)!important;--bk-on-accent:var(--bk-words-on-accent)!important;--bk-ink-on-accent:var(--bk-words-on-accent)!important}
:where(${root}) .schn-section :is(input,textarea):where(:not([class*="placeholder:"]),[class*="placeholder:text-bk-ink/"])::placeholder{color:color-mix(in srgb,currentColor 74%,transparent);opacity:1}
${root} :is(${NEEDS},${COLOR_FIELD}){--bk-ink:var(--bk-dark)}
${root} ${AGE_CARD}:nth-child(4n+3){--t4-on:var(--bk-ink-on-decor)}
${root} ${AGE_CARD}:nth-child(4n){--t4-on:var(--bk-words-on-accent)}
${root} ${AGE_CARD}>a,${root} ${AGE_CARD}>span>b{color:var(--t4-on,var(--bk-ink))}
${root} [data-section-type=feature_grid] .grid p{color:inherit}
${root} ${SMEAR}{content:none}
${root} ${ACCENT_CHIP}{background-color:color-mix(in srgb,var(--bk-accent) 42%,var(--bk-surface))!important}
${root} ${STEPS} p:first-child{color:var(--bk-secondary-on-ink)!important}
${root} ${STEPS} :is(li,p+p,h2+p){color:color-mix(in srgb,var(--bk-surface) 88%,transparent)!important}
${root} ${STEPS} li>span[aria-hidden]{box-shadow:inset 0 0 0 2px var(--bk-secondary-on-ink)!important}
${root} ${STEPS} ol>span+span{background:var(--bk-secondary-on-ink)}
${root} [data-order-timeline=light] p:first-child{color:var(--bk-primary-text)!important}
${root} ${MENU_WORDS}{position:relative}
${root} ${MENU_WORDS}::before{content:"";position:absolute;z-index:-1;inset:0 calc(50% - 50vw) -4.5rem;background:linear-gradient(var(--bk-surface) calc(100% - 6rem),color-mix(in srgb,var(--bk-surface) 84%,transparent) calc(100% - 4.25rem),transparent)}
${root} ${STORY_WORDS}{padding-top:7rem;background:linear-gradient(transparent,rgb(0 0 0/.42) 6.5rem)}
${root} ${STORY_WORDS}>p{opacity:1}
${root} ${ON_PRIMARY}{background:var(--bk-surface)!important;color:var(--bk-ink)!important;border-color:transparent!important}
${root} :is([data-section-type=cta_banner],[data-gift-teaser]) p{opacity:1}
${root} ${STRIP} .animate-marquee>span{min-width:100vw;justify-content:space-around}
`;
