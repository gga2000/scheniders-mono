// The part of every t3 look that reaches pages it does not draw itself
// (cart, checkout, tracking, policies): the buttons lose their hard ink
// outline and take the body face, and small print never uses a display
// face, only the titles do. The announcement bar goes quiet: plain words on
// the look's second ground, standing still where there is room for them.

export const baseSkin = (buttonRadius: string) => `
[data-store-root]{--look-display:var(--bk-font-display);--look-r:${buttonRadius}}
[data-store-root] :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_],[data-section-type=accordion_richtext],[data-section-type=pdp_add_to_cart],[data-section-type=sticky_cta_bar],[data-section-type=trust_strip],[data-section-type=policy_content],[data-section-type=brand_story],[data-section-type=faq_contact_split]){--bk-font-display:var(--bk-font-body)}
[data-store-root] :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_],[data-section-type=policy_content],[data-section-type=brand_story],[data-section-type=faq_contact_split]) :is(h1,h2){--bk-font-display:var(--look-display);font-family:var(--look-display)!important}
[data-store-root] :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_]) :is(button,a).w-full:not([data-tracker-order]),[data-store-root] [data-order-bar] button{border-radius:var(--look-r)!important}
[data-store-root] :is([data-section-type=sticky_cta_bar] .fixed,[data-order-bar]){border-top:1px solid var(--bk-divider)!important;box-shadow:none!important}
[data-store-root] [data-section-type=announcement_bar] [role=region]{background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important;border:0!important}
[data-store-root] [data-section-type=announcement_bar] [role=region] span{font-weight:500;letter-spacing:0;font-size:.8125rem}
@media (min-width:1024px){[data-store-root] [data-section-type=announcement_bar] [role=region]>div{display:flex;justify-content:center;animation:none}[data-store-root] [data-section-type=announcement_bar] [role=region]>div>:last-child{display:none}[data-store-root] [data-section-type=announcement_bar] [role=region]>div>span>:last-child>[aria-hidden]{display:none}}
[data-store-root] :is(button,a).font-display.font-black{font-family:var(--bk-font-body)!important;font-weight:700;border-color:transparent!important;box-shadow:none!important;border-radius:${buttonRadius}!important}
[data-store-root] :is(a.font-display.font-black,[data-section-type^=cart_] a)[href*="wa.me"]{background:transparent!important;color:var(--bk-ink)!important;border:1.5px solid var(--bk-ink)!important;box-shadow:none!important}
`;
