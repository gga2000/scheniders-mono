/** Every page of these looks: the root is any store with one of their headers. */
export const T4_ROOT = "[data-store-root]:has(:is(.t4d-head,.t4s-head,.t4m-head,.t4w-head,.t4n-head))";
/** Added to a selector on that root: the page reads from the right. The
 *  header says so, because `<html lang>` is only right once the page wakes. */
export const RTL = ":has([data-t4-rtl])";

// `data-own-focus`: the line or box around that field lights up instead.
// The body grows by a floating bar's height and is not the shop's colour, so
// the page's own colour is let down past its end.
// The order form's fields are paler than any page colour, so they read as
// empty places to write in.
// Grounds here run edge to edge and join (syrup into a cloth, a wall into a
// floor), so sections don't float in one by one: that opens seams.
// A name in the other language still sits on the page's own side: the page
// is told which side that is, or each line would pick one by its letters.
// The page about the shop and the questions open in the look's own large
// heading (`--t4-head` is its weight), like the home page's parts.
// On a phone the cart's bar already holds the way to the order form, so the
// same button is not drawn twice.
// The small things a browser would otherwise draw its own way, in the
// shop's colours, and lists that hold only links: without isolation such a
// line has no letter of its own to take its side from and goes left.
export const BASE_CSS = `
${T4_ROOT}{box-shadow:0 7rem 0 var(--bk-surface);caret-color:var(--bk-primary);accent-color:var(--bk-primary)}
${T4_ROOT}{--t4-side:left;text-align:var(--t4-side)}
${T4_ROOT}${RTL}{--t4-side:right}
${T4_ROOT}${RTL} :is(.t4d-heading,.t4s-heading,.t4m-heading,.t4w-heading,.t4n-heading){direction:rtl}
${T4_ROOT} .schn-section.reveal-init{opacity:1;transform:none}
${T4_ROOT} ::selection{background:var(--bk-primary);color:var(--bk-on-primary)}
${T4_ROOT} :is(a,button,input,select,textarea,summary):focus-visible:not([data-own-focus]){outline:2.5px solid currentColor;outline-offset:3px}
${T4_ROOT} [data-section-type=checkout_form] .bg-bk-surface{background-color:color-mix(in srgb,var(--bk-surface) 18%,white)}
${T4_ROOT} :is([data-brand-story=plain],[data-section-type=faq_contact_split],[data-section-type=policy_content],[data-section-type=order_tracker]) h1{font-weight:var(--t4-head,800);font-size:clamp(2.7rem,12vw,5.25rem);line-height:1.25}
${T4_ROOT} [data-section-type=faq_contact_split] h1+p{font-size:1.0625rem;line-height:1.75}
${T4_ROOT} [data-section-type=faq_contact_split] summary{min-height:4.25rem}
${T4_ROOT} [data-section-type=faq_contact_split] summary>span:first-child{font-size:1.1875rem}
${T4_ROOT} [data-section-type=faq_contact_split] section{padding-block:2rem}
${T4_ROOT} [data-brand-story=plain]{gap:2.25rem;padding-block:2rem}
${T4_ROOT} [data-brand-story=plain] a{border-radius:var(--bk-radius-input)}
${T4_ROOT} [data-section-type=order_tracker] section>div{padding:1.75rem 0 1rem;background:none!important;border:0!important;box-shadow:none!important}
${T4_ROOT} [data-section-type=order_tracker] section>div>div:first-child{align-items:stretch}
${T4_ROOT} [data-section-type=order_tracker] h1+p{max-width:none;line-height:1.75}
${T4_ROOT} [data-section-type=cart_line_items] h1{font-weight:var(--t4-head,800);font-size:clamp(2.3rem,10vw,4rem);line-height:1.3}
@media (max-width:639px){${T4_ROOT}:has([data-section-type=sticky_cta_bar] a[href$="/checkout"]) [data-section-type=cart_summary] a[href$="/checkout"]{display:none}}
${T4_ROOT} [data-section-type=order_tracker] input{background-color:color-mix(in srgb,var(--bk-surface) 18%,white)!important;border:1px solid color-mix(in srgb,var(--bk-ink) 28%,transparent)!important}
${T4_ROOT} [data-section-type=order_tracker] button{border-color:transparent!important}
${T4_ROOT} [data-brand-story=plain] p{font-size:1.1875rem;line-height:1.95;color:var(--bk-ink)}
@media (min-width:900px){${T4_ROOT} [data-brand-story=plain]{max-width:72rem;column-gap:5rem;padding-block:3.5rem}${T4_ROOT} [data-section-type=faq_contact_split] section{max-width:56rem;padding-block:4.5rem}}
${T4_ROOT} footer :is(li,li>a){unicode-bidi:isolate}
${T4_ROOT} [data-pdp-info=calm]>div>p:first-child:has(+h1){display:none}
`;
