/** Every page of these looks and of the t5 ones, which stand on the same
 *  shell: the root is any store with one of their headers. */
export const T4_ROOT = "[data-store-root]:has(:is(.t4d-head,.t4s-head,.t4m-head,.t4w-head,.t4n-head,.t5-head))";
/** Added to a selector on that root: the page reads from the right. The
 *  header says so, because `<html lang>` is only right once the page wakes. */
export const RTL = ":has([data-t4-rtl])";
/** The title over a list of products, in each look's own drawing. */
export const LIST_TITLE = ":is(.t4d-heading,.t4s-heading,.t4m-heading,.t4w-heading,.t4n-heading,.bk-t5)";
/** Added to what holds a list's cards: there is a single one. */
export const LONE_CHILD = ":not(:has(>:nth-child(2)))";
/** The shopper's own order (/my-order) and the panel that opens over it: the
 *  storefront's, drawn without sections. Added to a selector on the root. */
export const ORDER = ">main>[data-order-page]";
export const ORDER_SHEET = `${ORDER}~dialog`;
/** What the storefront rounds by a fixed amount, whatever a look's corners
 *  are: the photos of a basket or an order, and the shared basket's bar. */
export const FIXED_CORNERS = ':is([data-group-bar],[class*="rounded-[14px]"],.rounded-xl,.rounded-lg)';
const CART_LINE = "[data-section-type=cart_line_items] li>div:has(>div>[data-cart-line-name])";
const TOP_LINE = "[data-section-type=announcement_bar]>div";
/** Whatever is filled with the shop's green: the WhatsApp button. The server
 *  writes an inline style without the space. */
const ON_GREEN = ':is([style*="background-color:var(--bk-success"],[style*="background-color: var(--bk-success"])';

// `data-own-focus`: the line or box around that field lights up instead.
// The body grows by a floating bar's height and is not the shop's colour, so
// the page's own colour is let down past its end.
// The order form's fields are paler than any page colour, so they read as
// empty places to write in. The order bar at the phone's edge is part of the
// page, not of the form, and keeps the page's colour; so does the button that
// stands there while the cart is empty.
// Grounds here run edge to edge and join (syrup into a cloth, a wall into a
// floor), so sections don't float in one by one: that opens seams.
// A name in the other language still sits on the page's own side: the page
// is told which side that is, or each line would pick one by its letters.
// The page about the shop and the questions open in the look's own large
// heading (`--t4-head` is its weight), like the home page's parts.
// A long title has more room between its lines, and so has a Kurdish one
// with marks over and under its letters: as much as the look's face needs
// for them not to touch (`--t4-marked`).
// On a phone the cart's bar already holds the way to the order form, so the
// same button is not drawn twice.
// A small phone has no room for a cart line's photo, words and quantity side
// by side, so the quantity goes under them.
// An amount never breaks; an old price with no room beside it goes under.
// The shop's name keeps to its place in the bar: a long one gets smaller,
// then takes a second line. `--t4-bar` is what the look's bar holds beside it
// and `--t4-face` how wide its face is set. At the foot it is as large as
// the look likes (`--t4-foot`), as long as its longest word fits, and the
// mark under a Kurdish ڕ stays clear of the line below it.
// The green of these looks is deep, and the shop's dark ink can't be read on
// it, so a label there takes the ink only while it reads.
// The shop's own moving line over the header fills any screen, so it runs with
// no gap. An Arabic one begins at the right and moves that way, so its words
// come in in the order they are read.
// The order buttons' words may take two lines on a small phone: the marks over
// and under Arabic letters need the room between them.
// A list with nothing to narrow it by has no row with only "All" in it.
// Small figures (how many are in a category, the sum on the order button) are
// as dark as the words beside them: paler, they can't be read on these colours.
// The small things a browser would otherwise draw its own way, in the
// shop's colours, and lists that hold only links: without isolation such a
// line has no letter of its own to take its side from and goes left.
export const BASE_CSS = `
${T4_ROOT}{box-shadow:0 7rem 0 var(--bk-surface);caret-color:var(--bk-primary);accent-color:var(--bk-primary)}
${T4_ROOT}{--t4-side:left;--bk-letter-weight:var(--t4-head,800);text-align:var(--t4-side)}
${T4_ROOT}${RTL}{--t4-side:right}
${T4_ROOT}${RTL} ${LIST_TITLE}{direction:rtl}
${T4_ROOT} .schn-section.reveal-init{opacity:1;transform:none;will-change:auto}
${T4_ROOT} ${TOP_LINE}{border:0!important;padding-block:.5rem}
${T4_ROOT} ${TOP_LINE}[style*="--bk-accent"]{background:var(--bk-accent)!important;color:var(--bk-words-on-accent)!important}
${T4_ROOT} ${TOP_LINE} .font-label{font-family:var(--bk-font-body);font-size:.8125rem;letter-spacing:0;text-transform:none}
${T4_ROOT} ${TOP_LINE}>div>span{min-width:100vw;justify-content:space-around}
${T4_ROOT}${RTL} ${TOP_LINE}{display:flex;justify-content:flex-end}
${T4_ROOT}${RTL} ${TOP_LINE}>div{flex:none;animation-name:t4-line}
${T4_ROOT}${RTL} ${TOP_LINE}>div>span{flex-direction:row-reverse}
@keyframes t4-line{to{transform:translateX(50%)}}
${T4_ROOT} [data-sentence]{line-height:1.25}
${T4_ROOT} [data-marked]{line-height:var(--t4-marked,1.25)}
${T4_ROOT} ::selection{background:var(--bk-primary);color:var(--bk-on-primary)}
${T4_ROOT} :is(a,button,input,select,textarea,summary):focus-visible:not([data-own-focus]){outline:2.5px solid currentColor;outline-offset:3px}
${T4_ROOT} [data-section-type=checkout_form] :where(form) .bg-bk-surface:not(:where([data-order-bar])){background-color:var(--bk-field)}
${T4_ROOT} :is([data-brand-story=plain],[data-section-type=faq_contact_split],[data-section-type=policy_content],[data-section-type=order_tracker]) h1{font-weight:var(--t4-head,800);font-size:clamp(2.7rem,12vw,5.25rem);line-height:1.25}
${T4_ROOT} [data-section-type=faq_contact_split] h1+p{margin-top:1.25rem;font-size:1.0625rem;line-height:1.75}
${T4_ROOT} [data-section-type=faq_contact_split] summary{min-height:4.25rem}
${T4_ROOT} [data-section-type=faq_contact_split] summary>span:first-child{font-size:1.1875rem}
${T4_ROOT} [data-section-type=faq_contact_split] section{padding-block:2rem}
${T4_ROOT} [data-brand-story=plain]{gap:2.25rem;padding-block:2rem}
${T4_ROOT} [data-brand-story=plain] a{border-radius:var(--bk-radius-input)}
${T4_ROOT} [data-section-type=order_tracker] section>div{padding:1.75rem 0 1rem}
${T4_ROOT} [data-section-type=order_tracker] h1+p{max-width:none;line-height:1.75}
${T4_ROOT} [data-section-type=cart_line_items] h1{font-weight:var(--t4-head,800);font-size:clamp(2.3rem,10vw,4rem);line-height:1.3}
@media (max-width:639px){${T4_ROOT}:has([data-section-type=sticky_cta_bar] a[href$="/checkout"]) [data-section-type=cart_summary] a[href$="/checkout"]{display:none}}
${T4_ROOT} [data-section-type=order_tracker] input{background-color:var(--bk-field)!important;border:1px solid color-mix(in srgb,var(--bk-ink) 28%,transparent)!important}
${T4_ROOT} ${ON_GREEN}{color:var(--bk-ink-on-success)!important}
${T4_ROOT} [data-brand-story=plain] p{font-size:1.1875rem;line-height:1.95;color:var(--bk-ink)}
@media (min-width:900px){${T4_ROOT} [data-brand-story=plain]{max-width:72rem;column-gap:5rem;padding-block:3.5rem}${T4_ROOT} [data-section-type=faq_contact_split] section{max-width:56rem;padding-block:4.5rem}}
${T4_ROOT} .bg-bk-primary>span>.leading-tight{line-height:1.35}
@media (max-width:359px){
${T4_ROOT} .bg-bk-primary:has(>span>.leading-tight){padding:.55rem .85rem}
${T4_ROOT} .bg-bk-primary>span>.leading-tight>.font-bk-display{font-size:17px}
${T4_ROOT} ${CART_LINE}{flex-wrap:wrap}
${T4_ROOT} ${CART_LINE}>div:has(>[data-cart-line-name]){flex:1 1 55%}
${T4_ROOT} ${CART_LINE}>div:last-child{flex:1 0 100%;flex-direction:row;align-items:center;justify-content:space-between}
${T4_ROOT}${RTL} ${CART_LINE}>div:last-child{flex-direction:row-reverse}
}
${T4_ROOT} :is([data-t4-price] bdi,[data-self-confirm] dl>div>dt+dd>bdi){white-space:nowrap}
${T4_ROOT} [data-catalog-rail]:not(:has(>button+button)){display:none}
${T4_ROOT} [data-catalog-rail] button>span+span{opacity:1}
${T4_ROOT} .bg-bk-primary [class*="text-bk-on-primary/"]{color:inherit}
.t4-bar-name,.t4-foot-name{unicode-bidi:plaintext}
.t4-bar-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:normal;overflow-wrap:anywhere;text-wrap:balance;padding-block:.15em;font-size:min(1em,max(1rem,calc((100vw - var(--t4-bar))/(var(--ems)*var(--t4-face,1)))))}
.t4-foot-name{--t4-wide:min(100vw - 2.5rem,78rem);padding-bottom:.2em;font-size:min(var(--t4-foot),calc(var(--t4-wide)/(var(--word)*1.06)),max(2rem,calc(var(--t4-wide)*2.7/var(--ems))))}
${T4_ROOT}${ORDER_SHEET} :is(input,select,textarea){background-color:var(--t4-field,var(--bk-field))}
${T4_ROOT} footer :is(li,li>a){unicode-bidi:isolate}
${T4_ROOT} [data-section-type=order_confirmation] [data-i18n-field=eyebrow_i18n]{margin-top:1rem}
${T4_ROOT} [data-section-type=order_confirmation] h1{font-weight:var(--t4-head,800);font-size:clamp(2.2rem,10vw,3.4rem);line-height:1.3}
${T4_ROOT} [data-pdp-info=calm]>div>p:first-child:has(+h1){display:none}
`;
